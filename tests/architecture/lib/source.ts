/**
 * Reading the codebase for the architecture tests: the files, parsed with the
 * TypeScript compiler, and a report format every rule shares.
 *
 * Paths are repo-relative with `/` separators on every OS, so exceptions and
 * messages read the same on Windows and in CI.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";

export interface Source {
    path: string;
    text: string;
}

export interface Violation {
    file: string;
    line: number;
    message: string;
    /** The route handler (GET, POST, …) it's about, when the rule checks per handler. */
    method?: string;
}

/** A file a rule doesn't apply to, and why. Every exception needs a reason. */
export interface Exception {
    file: string;
    reason: string;
    /** Only this handler of the file is excused; without it, the whole file is. */
    method?: string;
}

const SKIPPED_DIRS = new Set(["node_modules", ".next", ".git"]);

/** Every `.ts`/`.tsx` file under `root` (repo-relative) that `filter` accepts, sorted. */
export function listSources(root: string, filter: (path: string) => boolean = () => true): Source[] {
    const cwd = process.cwd();
    const found: Source[] = [];
    const walk = (dir: string) => {
        if (!existsSync(dir)) return;
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const full = join(dir, entry.name);
            if (entry.isDirectory()) {
                if (!SKIPPED_DIRS.has(entry.name)) walk(full);
                continue;
            }
            if (!/\.tsx?$/.test(entry.name)) continue;
            const path = relative(cwd, full).split(sep).join("/");
            if (filter(path)) found.push({ path, text: readFileSync(full, "utf8") });
        }
    };
    walk(join(cwd, root));
    return found.sort((a, b) => a.path.localeCompare(b.path));
}

export function parse(source: Source): ts.SourceFile {
    const kind = source.path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    return ts.createSourceFile(source.path, source.text, ts.ScriptTarget.Latest, true, kind);
}

/** The 1-based line a node starts on. */
export function lineOf(file: ts.SourceFile, node: ts.Node): number {
    return file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
}

/** Calls `visit` on every node of `file`, depth first. */
export function walk(file: ts.SourceFile, visit: (node: ts.Node) => void): void {
    const go = (node: ts.Node) => {
        visit(node);
        ts.forEachChild(node, go);
    };
    go(file);
}

/** A test file, which no rule checks. */
export const isTest = (path: string) => /\.test\.tsx?$/.test(path);

/**
 * The lines a rule's test prints: each violation not covered by an exception,
 * and each exception no violation needs any more (so the list can't go stale).
 */
export function report(rule: string, guide: string, violations: Violation[], exceptions: Exception[]): string[] {
    const covers = (exception: Exception, violation: Violation) =>
        exception.file === violation.file && (!exception.method || exception.method === violation.method);
    const lines = violations
        .filter((violation) => !exceptions.some((exception) => covers(exception, violation)))
        .map((violation) => {
            const method = violation.method ? ` ${violation.method}` : "";
            return `${rule}: ${violation.file}:${violation.line}${method} ${violation.message} (see ${guide})`;
        });
    for (const exception of exceptions) {
        const name = exception.method ? `${exception.file} ${exception.method}` : exception.file;
        if (!exception.reason.trim()) lines.push(`${rule}: the exception for ${name} has no reason`);
        if (!violations.some((violation) => covers(exception, violation))) {
            lines.push(`${rule}: ${name} follows the rule now: remove its exception`);
        }
    }
    return lines;
}
