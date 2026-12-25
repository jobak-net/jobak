/** What several rules need from a route file: its `withMiddlewares(options, …)` calls. */
import ts from "typescript";

import { walk } from "../lib/source";

export const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

export function isWithMiddlewaresCall(node: ts.Node): node is ts.CallExpression {
    return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "withMiddlewares";
}

/** The options object of each `withMiddlewares(...)` call in the file. */
export function middlewareOptions(file: ts.SourceFile): ts.ObjectLiteralExpression[] {
    const found: ts.ObjectLiteralExpression[] = [];
    walk(file, (node) => {
        if (isWithMiddlewaresCall(node) && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0])) {
            found.push(node.arguments[0]);
        }
    });
    return found;
}

export function property(options: ts.ObjectLiteralExpression, name: string): ts.ObjectLiteralElementLike | undefined {
    return options.properties.find((p) => p.name && ts.isIdentifier(p.name) && p.name.text === name);
}
