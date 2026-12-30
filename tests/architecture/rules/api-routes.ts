/** Every route handler goes through withMiddlewares, and does none of its jobs itself. */
import ts from "typescript";

import { lineOf, parse, type Source, type Violation, walk } from "../lib/source";
import { HTTP_METHODS, isWithMiddlewaresCall } from "./routes";

export function checkApiRoutes(sources: Source[]): Violation[] {
    const violations: Violation[] = [];
    for (const source of sources) {
        const file = parse(source);
        const flag = (node: ts.Node, message: string) =>
            violations.push({ file: source.path, line: lineOf(file, node), message });

        for (const statement of file.statements) {
            const exported = ts.canHaveModifiers(statement) &&
                ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
            if (!exported) continue;
            if (ts.isFunctionDeclaration(statement) && statement.name && HTTP_METHODS.has(statement.name.text)) {
                flag(statement, `${statement.name.text} is a plain function: wrap it in withMiddlewares`);
            }
            if (ts.isVariableStatement(statement)) {
                for (const declaration of statement.declarationList.declarations) {
                    if (!ts.isIdentifier(declaration.name) || !HTTP_METHODS.has(declaration.name.text)) continue;
                    if (!declaration.initializer || !isWithMiddlewaresCall(declaration.initializer)) {
                        flag(declaration, `${declaration.name.text} is not withMiddlewares(…)`);
                    }
                }
            }
            if (ts.isImportDeclaration(statement)) continue;
        }

        for (const statement of file.statements) {
            if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier) &&
                statement.moduleSpecifier.text.startsWith("@clerk/")) {
                flag(statement, "imports Clerk: authentication is withMiddlewares' `auth` option");
            }
        }

        walk(file, (node) => {
            if (ts.isTryStatement(node)) flag(node, "has its own try/catch: throw an exception instead");
            if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
                ["json", "formData", "text"].includes(node.expression.name.text) &&
                ts.isIdentifier(node.expression.expression) && ["request", "req"].includes(node.expression.expression.text)) {
                flag(node, `reads request.${node.expression.name.text}(): declare a \`body\` schema instead`);
            }
        });
    }
    return violations;
}
