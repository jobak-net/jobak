/** Modules keep their entry points and layers. */
import ts from "typescript";

import { lineOf, parse, type Source, type Violation } from "../lib/source";

const FRONTEND_MODULE = /^src\/frontend\/modules\/([^/]+)\//;

export function checkModuleShape(sources: Source[]): Violation[] {
    const violations: Violation[] = [];
    const paths = new Set(sources.map((source) => source.path));

    const modules = new Set(sources.map((s) => FRONTEND_MODULE.exec(s.path)?.[1]).filter((m): m is string => !!m));
    for (const name of [...modules].sort()) {
        const base = `src/frontend/modules/${name}`;
        if (!paths.has(`${base}/index.ts`) && !paths.has(`${base}/index.tsx`)) {
            violations.push({ file: `${base}/index.ts`, line: 1, message: `module "${name}" has no index.ts entry` });
        }
    }

    for (const source of sources) {
        if (/^src\/frontend\/modules\/[^/]+\/server\.ts$/.test(source.path)) {
            const first = parse(source).statements[0];
            const ok = first && ts.isImportDeclaration(first) && !first.importClause &&
                ts.isStringLiteral(first.moduleSpecifier) && first.moduleSpecifier.text === "server-only";
            if (!ok) violations.push({ file: source.path, line: 1, message: "must start with import \"server-only\"" });
        }

        if (/^src\/backend\/modules\/.+\/domain\//.test(source.path)) {
            const file = parse(source);
            for (const statement of file.statements) {
                const specifier = (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) &&
                    statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)
                    ? statement.moduleSpecifier.text : null;
                if (specifier && /(^|\/)infrastructure(\/|$)/.test(specifier)) {
                    violations.push({ file: source.path, line: lineOf(file, statement), message: `domain imports infrastructure (${specifier})` });
                }
            }
        }
    }
    return violations;
}
