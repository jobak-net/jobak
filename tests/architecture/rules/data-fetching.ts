/** Frontend code reaches the network through clientFetch / serverFetch, never fetch itself. */
import ts from "typescript";

import { lineOf, parse, type Source, type Violation, walk } from "../lib/source";

const ALLOWED = new Set([
    "src/frontend/shared/api/client-fetch.ts",
    "src/frontend/shared/api/server-fetch.ts",
    "src/frontend/modules/job-collection/lib/apify-client.ts",
    "src/frontend/modules/ai-tools/shared/lib/steel-client.ts",
]);

function insideType(node: ts.Node): boolean {
    for (let n: ts.Node | undefined = node.parent; n; n = n.parent) {
        if (ts.isTypeNode(n)) return true;
        if (ts.isStatement(n) || ts.isExpression(n)) return false;
    }
    return false;
}

/** `fetch` used as a value: called, passed, stored. Not a property name, declaration or type. */
function isGlobalFetchReference(node: ts.Identifier): boolean {
    if (node.text !== "fetch") return false;
    const parent = node.parent;
    if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false;
    if ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertySignature(parent) ||
        ts.isPropertyDeclaration(parent)) && parent.name === node) return false;
    if ((ts.isParameter(parent) || ts.isVariableDeclaration(parent) || ts.isBindingElement(parent) ||
        ts.isFunctionDeclaration(parent) || ts.isImportSpecifier(parent)) && parent.name === node) return false;
    if (ts.isTypeQueryNode(parent) || insideType(node)) return false;
    return true;
}

export function checkDataFetching(sources: Source[]): Violation[] {
    const violations: Violation[] = [];
    for (const source of sources) {
        if (ALLOWED.has(source.path)) continue;
        const file = parse(source);
        walk(file, (node) => {
            if (ts.isIdentifier(node) && isGlobalFetchReference(node)) {
                violations.push({
                    file: source.path,
                    line: lineOf(file, node),
                    message: "uses fetch: call clientFetch / serverFetch (TanStack Query in the browser)",
                });
            }
        });
    }
    return violations;
}
