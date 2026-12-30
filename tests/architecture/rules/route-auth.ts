/** Every route says who may call it; anything not `required` is a deliberate public route. */
import ts from "typescript";

import { lineOf, parse, type Source, type Violation } from "../lib/source";
import { middlewareOptions, property } from "./routes";

/** The exported handler a withMiddlewares call belongs to (`export const GET = …`), if any. */
function handlerOf(options: ts.Node): string | undefined {
    for (let node: ts.Node | undefined = options.parent; node; node = node.parent) {
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) return node.name.text;
    }
    return undefined;
}

/**
 * A violation for each withMiddlewares call with no `auth`, and for each one
 * whose `auth` isn't "required" (the test lists those it allows, with reasons).
 */
export function checkRouteAuth(sources: Source[]): Violation[] {
    const violations: Violation[] = [];
    for (const source of sources) {
        const file = parse(source);
        for (const options of middlewareOptions(file)) {
            const auth = property(options, "auth");
            if (!auth) {
                violations.push({ file: source.path, line: lineOf(file, options), message: "states no `auth`: say \"required\", \"optional\" or \"none\"" });
                continue;
            }
            const value = ts.isPropertyAssignment(auth) && ts.isStringLiteral(auth.initializer) ? auth.initializer.text : null;
            if (value !== "required") {
                violations.push({
                    file: source.path,
                    line: lineOf(file, auth),
                    method: handlerOf(options),
                    message: `is public (auth: ${value ?? "?"}): list it in PUBLIC_ROUTES with its method and a reason`,
                });
            }
        }
    }
    return violations;
}
