/**
 * The MCP module's tools stay registered, never take a user id, and reach other
 * modules only through their entries.
 *
 *  1. Every `tools/<name>.tool.ts` is imported by `tools/index.ts`, the list
 *     the endpoint registers: a tool file left out of it is dead code.
 *  2. No property inside a tool's `input` is a user id (`userId`, `user_id`,
 *     `externalId`): the caller comes from the token, through `runTool`.
 *  3. A value import of another module is its entry (`@/backend/modules/<name>`)
 *     or its `composition`, never a file inside it. Type-only imports are
 *     erased at build time and may point anywhere.
 */
import ts from "typescript";

import { lineOf, parse, type Source, type Violation, walk } from "../lib/source";

const MODULE = "src/backend/modules/mcp/";
const TOOLS = `${MODULE}tools/`;
const TOOL_FILE = /^src\/backend\/modules\/mcp\/tools\/([^/]+)\.tool\.ts$/;
const USER_ID_KEYS = new Set(["userId", "user_id", "externalId"]);
const DEEP_IMPORT = /^@\/backend\/modules\/[^/]+\/(.+)$/;

function keyName(name: ts.PropertyName | undefined): string | undefined {
    if (!name) return undefined;
    if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
    return undefined;
}

export function checkMcpTools(sources: Source[]): Violation[] {
    const violations: Violation[] = [];

    const index = sources.find((source) => source.path === `${TOOLS}index.ts`);
    const registered = new Set<string>();
    if (index) {
        for (const statement of parse(index).statements) {
            if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
                registered.add(statement.moduleSpecifier.text);
            }
        }
    }

    for (const source of sources) {
        if (!source.path.startsWith(MODULE)) continue;
        const file = parse(source);

        const tool = TOOL_FILE.exec(source.path)?.[1];
        if (tool && !registered.has(`./${tool}.tool`)) {
            violations.push({ file: source.path, line: 1, message: `tool file not registered in ${TOOLS}index.ts` });
        }

        walk(file, (node) => {
            if (tool && ts.isPropertyAssignment(node) && keyName(node.name) === "input") {
                const inside = (child: ts.Node): void => {
                    if ((ts.isPropertyAssignment(child) || ts.isShorthandPropertyAssignment(child)) &&
                        USER_ID_KEYS.has(keyName(child.name) ?? "")) {
                        violations.push({
                            file: source.path,
                            line: lineOf(file, child),
                            message: `the tool's input takes "${keyName(child.name)}": the user comes from the token (runTool), never the input`,
                        });
                    }
                    ts.forEachChild(child, inside);
                };
                ts.forEachChild(node.initializer, inside);
            }

            if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && !node.importClause?.isTypeOnly) {
                const deep = DEEP_IMPORT.exec(node.moduleSpecifier.text)?.[1];
                if (deep && deep !== "composition") {
                    violations.push({
                        file: source.path,
                        line: lineOf(file, node),
                        message: `imports "${node.moduleSpecifier.text}": use the module's entry (@/backend/modules/<name>) or its composition`,
                    });
                }
            }
        });
    }
    return violations;
}
