/** Inputs are Zod schemas: one per validation file, body schemas tied to their contract, params declared. */
import ts from "typescript";

import { lineOf, parse, type Source, type Violation } from "../lib/source";
import { middlewareOptions, property } from "./routes";

const isValidationFile = (path: string) => /^src\/backend\/modules\/.+\/validation\/[^/]+\.ts$/.test(path);
const isRoute = (path: string) => /^src\/app\/api\/.+\/route\.ts$/.test(path);

function exportedSchemaNames(file: ts.SourceFile): string[] {
    const names: string[] = [];
    for (const statement of file.statements) {
        const exported = ts.canHaveModifiers(statement) &&
            ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
        if (!exported) continue;
        if (ts.isVariableStatement(statement)) {
            for (const d of statement.declarationList.declarations) {
                if (ts.isIdentifier(d.name) && d.name.text.endsWith("Schema")) names.push(d.name.text);
            }
        }
        if (ts.isFunctionDeclaration(statement) && statement.name?.text.endsWith("Schema")) names.push(statement.name.text);
    }
    return names;
}

export function checkValidation(sources: Source[]): Violation[] {
    const violations: Violation[] = [];
    const byPath = new Map(sources.map((source) => [source.path, source]));

    for (const source of sources.filter((s) => isValidationFile(s.path))) {
        const names = exportedSchemaNames(parse(source));
        if (names.length !== 1) {
            violations.push({ file: source.path, line: 1, message: `exports ${names.length} schemas (${names.join(", ") || "none"}): one per file` });
        }
    }

    for (const source of sources.filter((s) => isRoute(s.path))) {
        const file = parse(source);
        const imports = new Map<string, string>();
        for (const statement of file.statements) {
            if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
            const bindings = statement.importClause?.namedBindings;
            if (bindings && ts.isNamedImports(bindings)) {
                for (const element of bindings.elements) imports.set(element.name.text, statement.moduleSpecifier.text);
            }
        }
        const dynamic = /\/\[[^/]+\]\//.test(source.path);

        for (const options of middlewareOptions(file)) {
            const body = property(options, "body");
            if (body && ts.isPropertyAssignment(body) && ts.isIdentifier(body.initializer)) {
                const specifier = imports.get(body.initializer.text);
                const schemaPath = specifier?.startsWith("@/") ? `src/${specifier.slice(2)}.ts` : undefined;
                const schemaFile = schemaPath ? byPath.get(schemaPath) : undefined;
                if (schemaFile && !schemaFile.text.includes("satisfies z.ZodType<")) {
                    violations.push({ file: schemaFile.path, line: 1, message: `${body.initializer.text} is a body schema without \`satisfies z.ZodType<Contract>\`` });
                }
            }
            if (dynamic && !property(options, "params")) {
                violations.push({ file: source.path, line: lineOf(file, options), message: "has a [segment] but no `params` schema" });
            }
        }
    }
    return violations;
}
