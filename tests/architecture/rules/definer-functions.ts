/**
 * A `SECURITY DEFINER` function in a migration runs with its owner's rights,
 * so who may call it is the whole of its security. On Supabase, a function
 * created in `public` is granted EXECUTE directly to `anon` and `authenticated`
 * (default privileges), and the Data API exposes it as an RPC: revoking from
 * PUBLIC alone leaves both of them able to call it.
 *
 * The rule: every SECURITY DEFINER function has, in some migration, a
 * `REVOKE … ON FUNCTION <name>(…) FROM …` naming PUBLIC, anon and
 * authenticated. It then grants EXECUTE only to the roles that need it.
 *
 * The test database is plain Postgres, which has no such default grant, so an
 * integration test can't see the gap: this rule reads the SQL instead.
 */
import type { Source, Violation } from "../lib/source";

const REQUIRED_ROLES = ["public", "anon", "authenticated"];

/** Blanks dollar-quoted bodies and comments (`/* … *\/`, `--`), keeping line breaks so lines still count. */
function stripBodies(sql: string): string {
    const blank = (text: string) => text.replace(/[^\n]/g, " ");
    return sql
        .replace(/\$([A-Za-z_]*)\$[\s\S]*?\$\1\$/g, blank)
        .replace(/\/\*[\s\S]*?\*\//g, blank)
        .replace(/--[^\n]*/g, blank);
}

interface Statement {
    text: string;
    line: number;
}

function statements(sql: string): Statement[] {
    const stripped = stripBodies(sql);
    const found: Statement[] = [];
    let start = 0;
    for (let i = 0; i <= stripped.length; i++) {
        if (i === stripped.length || stripped[i] === ";") {
            const text = stripped.slice(start, i);
            const lead = text.length - text.trimStart().length;
            const line = stripped.slice(0, start + lead).split("\n").length;
            if (text.trim()) found.push({ text: text.trim(), line });
            start = i + 1;
        }
    }
    return found;
}

const CREATE = /^CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?([A-Za-z_][A-Za-z0-9_]*)\s*\(/i;
const REVOKE = /^REVOKE\s+[\s\S]*?\bON\s+FUNCTION\s+(?:public\.)?([A-Za-z_][A-Za-z0-9_]*)\s*\([^)]*\)\s+FROM\s+([\s\S]+)$/i;

export function checkDefinerFunctions(migrations: Source[]): Violation[] {
    /** Each definer function's latest definition. */
    const definers = new Map<string, { file: string; line: number }>();
    const revoked = new Set<string>();

    for (const migration of migrations) {
        for (const statement of statements(migration.text)) {
            const created = statement.text.match(CREATE);
            if (created) {
                const name = created[1].toLowerCase();
                if (/\bSECURITY\s+DEFINER\b/i.test(statement.text)) {
                    definers.set(name, { file: migration.path, line: statement.line });
                } else {
                    definers.delete(name); // redefined as an ordinary function
                }
                continue;
            }
            const revoke = statement.text.match(REVOKE);
            if (revoke) {
                const roles = revoke[2].split(",").map((role) => role.trim().toLowerCase());
                if (REQUIRED_ROLES.every((role) => roles.includes(role))) revoked.add(revoke[1].toLowerCase());
            }
        }
    }

    const violations: Violation[] = [];
    for (const [name, where] of definers) {
        if (revoked.has(name)) continue;
        violations.push({
            file: where.file,
            line: where.line,
            message: `SECURITY DEFINER function ${name}() is never revoked from PUBLIC, anon and authenticated`,
        });
    }
    return violations.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}
