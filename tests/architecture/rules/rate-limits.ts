/** Backend code that calls an outside service counts the call against a named policy first. */
import ts from "typescript";

import { lineOf, parse, type Source, type Violation, walk } from "../lib/source";

function calls(file: ts.SourceFile, name: string): ts.CallExpression[] {
    const found: ts.CallExpression[] = [];
    walk(file, (node) => {
        if (!ts.isCallExpression(node)) return;
        const callee = node.expression;
        const direct = ts.isIdentifier(callee) && callee.text === name;
        const global = ts.isPropertyAccessExpression(callee) && callee.name.text === name &&
            ts.isIdentifier(callee.expression) && callee.expression.text === "globalThis";
        if (direct || global) found.push(node);
    });
    return found;
}

export function checkRateLimits(sources: Source[]): Violation[] {
    const violations: Violation[] = [];
    for (const source of sources) {
        const file = parse(source);
        const fetches = calls(file, "fetch");
        if (fetches.length > 0 && calls(file, "enforceRateLimit").length === 0) {
            violations.push({
                file: source.path,
                line: lineOf(file, fetches[0]!),
                message: "calls fetch without enforceRateLimit(\"<policy>\", key) in the same file",
            });
        }
    }
    return violations;
}
