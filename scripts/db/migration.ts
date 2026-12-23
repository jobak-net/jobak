#!/usr/bin/env node
/**
 * Database migration runner
 *
 * Applies the numbered SQL files under db/<target>/ in order. The 000_*.sql
 * files create two tracking tables — `_migrations` for schema/feature files
 * and `_seed_migrations` for anything with "seed" in its filename — so
 * re-runs only apply what's new, and seed history can be queried separately
 * from schema history.
 *
 * Usage:
 *   tsx scripts/db/migration.ts              interactive: asks which DB, then runs
 *   tsx scripts/db/migration.ts supabase      run migrations for db/supabase directly
 *   tsx scripts/db/migration.ts supabase --dry-run   list pending files without applying
 *   tsx scripts/db/migration.ts postgres      a plain (self-hosted) Postgres, via DATABASE_URL
 *
 * The `postgres` target runs db/postgres/000_supabase_compat.sql first — the
 * roles, `auth` schema and `extensions` schema Supabase provides — and then the
 * same db/supabase history, recorded under the same file names. One history,
 * two kinds of database. `applyMigrations` is exported for the tests.
 */

import * as readline from "readline";
import { readdirSync, readFileSync, existsSync } from "fs";
import { basename, join } from "path";
import { Client } from "pg";

/*
 * The same TLS decision the app makes. Shared rather than reimplemented: this
 * script connects to the same database with the same credentials, and a second
 * copy of the rule is one that drifts.
 */
import { resolveSslConfig } from "../../src/backend/shared/database/ssl";

// Each entry maps a picker label to the folder under db/ and the env var
// holding its Postgres connection string. Add a new DB by adding a row here —
// the picker and the "does db/<target> exist" check both key off this list.
// `dirs` are applied in order: every 000_*.sql of each (untracked, run every
// time), then the numbered files of each, recorded by file name.
const TARGETS = [
    {
        key: "supabase",
        label: "Supabase",
        dirs: ["supabase"],
        envVar: "SUPABASE_DB_URL",
    },
    {
        key: "postgres",
        label: "Postgres (self-hosted)",
        dirs: ["postgres", "supabase"],
        envVar: "DATABASE_URL",
    },
] as const;

type Target = (typeof TARGETS)[number];
export type TargetKey = Target["key"];

// Next's own precedence: .env.local wins over .env, and a real environment
// variable wins over both. Reading only .env — as this did — meant a developer
// who put SUPABASE_DB_URL where Next reads it got "SUPABASE_DB_URL is not set"
// from the migrator while the app connected fine.
const ENV_FILES = [".env.local", ".env"] as const;

function loadDotEnv() {
    for (const file of ENV_FILES) {
        let content: string;

        try {
            content = readFileSync(join(process.cwd(), file), "utf-8");
        } catch {
            continue; // Not present — try the next, then fall back to the real environment.
        }

        for (const line of content.split("\n")) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith("#")) continue;

            const [key, ...rest] = trimmed.split("=");
            if (!key || rest.length === 0) continue;

            // First writer wins, which is what gives .env.local its precedence
            // over .env and gives the real environment precedence over both.
            if (!process.env[key.trim()]) {
                process.env[key.trim()] = rest.join("=").trim();
            }
        }
    }
}

function askQuestion(rl: readline.Interface, question: string): Promise<string> {
    return new Promise((resolve) => rl.question(question, (answer) => resolve(answer.trim())));
}

async function pickTarget(): Promise<Target> {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    console.log("\nWhich database do you want to migrate?\n");
    TARGETS.forEach((t, i) => console.log(`  [${i + 1}] ${t.label}`));
    const choice = await askQuestion(rl, "\nSelect a database: ");
    rl.close();

    const index = parseInt(choice, 10) - 1;
    const target = TARGETS[index];
    if (!target) {
        throw new Error(`Invalid selection: "${choice}"`);
    }
    return target;
}

function resolveTarget(name: string): Target {
    const target = TARGETS.find((t) => t.key === name || t.label.toLowerCase() === name.toLowerCase());
    if (!target) {
        const known = TARGETS.map((t) => t.key).join(", ");
        throw new Error(`Unknown database "${name}". Known: ${known}`);
    }
    return target;
}

function listSqlFiles(dbDir: string): string[] {
    if (!existsSync(dbDir)) {
        throw new Error(`No migrations folder found at ${dbDir}`);
    }
    return readdirSync(dbDir)
        .filter((f) => f.endsWith(".sql"))
        .sort(); // numeric prefixes (001_, 002_, ...) sort correctly as strings
}

/**
 * The files a target applies, as paths relative to db/: `untracked` (the
 * 000_*.sql setup files, run every time, in `dirs` order) and `tracked` (the
 * numbered migrations, applied once each, in `dirs` order).
 */
export function migrationFiles(
    targetKey: TargetKey,
    dbRoot: string = join(process.cwd(), "db"),
): { untracked: string[]; tracked: string[] } {
    const target = resolveTarget(targetKey);
    const untracked: string[] = [];
    const tracked: string[] = [];
    for (const dir of target.dirs) {
        for (const file of listSqlFiles(join(dbRoot, dir))) {
            (file.startsWith("000_") ? untracked : tracked).push(`${dir}/${file}`);
        }
    }
    return { untracked, tracked };
}

// A file is a "seed" if its name (after the numeric prefix) contains "seed" —
// e.g. 002_seed_sources.sql. Everything else is a schema/feature migration.
// This only decides which tracking table records it; run order is unaffected.
function trackingTableFor(filename: string): "_migrations" | "_seed_migrations" {
    return /seed/i.test(filename) ? "_seed_migrations" : "_migrations";
}

async function getAppliedMigrations(client: Client, table: "_migrations" | "_seed_migrations"): Promise<Set<string>> {
    const result = await client.query<{ filename: string }>(`SELECT filename FROM ${table};`);
    return new Set(result.rows.map((r) => r.filename));
}

export interface ApplyOptions {
    dryRun?: boolean;
    log?: (line: string) => void;
    /** The folder holding supabase/ and postgres/. Default: <cwd>/db. */
    dbRoot?: string;
}

/**
 * Applies a target's pending migrations to the database at `connectionString`:
 * the untracked setup files first, then each pending file in its own
 * transaction, recorded under its file name. A failure names the file.
 */
export async function applyMigrations(
    targetKey: TargetKey,
    connectionString: string,
    options: ApplyOptions = {},
): Promise<{ applied: string[]; pending: string[] }> {
    const { dryRun = false, log = () => {}, dbRoot = join(process.cwd(), "db") } = options;
    const target = resolveTarget(targetKey);
    const { untracked, tracked } = migrationFiles(targetKey, dbRoot);

    /*
     * Without `ssl`, Supabase rejects the connection outright:
     *   (ESSLREQUIRED) SSL connection is required for user: postgres
     * `resolveSslConfig` verifies against SUPABASE_DB_CA_CERT where it is set,
     * and returns false for a local container (or `sslmode=disable`).
     */
    const client = new Client({
        connectionString,
        ssl: resolveSslConfig(connectionString),
    });
    await client.connect();

    try {
        // The 000_*.sql files create _migrations/_seed_migrations (and, for
        // postgres, what Supabase provides), so they must run before either
        // table can be queried. They are idempotent and small: run them
        // unconditionally ahead of the tracked loop below.
        for (const file of untracked) {
            await runFile(client, dbRoot, file);
        }

        const appliedMigrations = await getAppliedMigrations(client, "_migrations");
        const appliedSeeds = await getAppliedMigrations(client, "_seed_migrations");

        const pending = tracked.filter((file) => {
            const name = basename(file);
            const applied = trackingTableFor(name) === "_seed_migrations" ? appliedSeeds : appliedMigrations;
            return !applied.has(name);
        });

        if (pending.length === 0) {
            log(`\n${target.label} is up to date — nothing to apply.`);
            return { applied: [], pending };
        }

        log(`\nPending migrations for ${target.label} (db/${target.dirs.join(" + db/")}):`);
        pending.forEach((f) => log(`  - ${f}`));

        if (dryRun) {
            log("\n--dry-run: no changes applied.");
            return { applied: [], pending };
        }

        const applied: string[] = [];
        for (const file of pending) {
            const name = basename(file);
            log(`Applying ${file} ...`);
            await client.query("BEGIN");
            try {
                await runFile(client, dbRoot, file);
                await client.query(`INSERT INTO ${trackingTableFor(name)} (filename) VALUES ($1);`, [name]);
                await client.query("COMMIT");
                applied.push(file);
            } catch (error) {
                await client.query("ROLLBACK");
                throw error;
            }
        }

        log(`\nDone — applied ${applied.length} migration(s).`);
        return { applied, pending };
    } finally {
        await client.end();
    }
}

/** Runs one SQL file; an error says which file it came from. */
async function runFile(client: Client, dbRoot: string, file: string): Promise<void> {
    try {
        await client.query(readFileSync(join(dbRoot, file), "utf-8"));
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`${file} failed: ${reason}`, { cause: error });
    }
}

function connectionStringFor(target: Target): string {
    const url = process.env[target.envVar]?.trim();
    if (!url) {
        throw new Error(
            target.key === "supabase"
                ? `SUPABASE_DB_URL is not set. Add it to .env — it's the Postgres connection string ` +
                      `from your Supabase project's Database settings (not the API URL/anon key).`
                : `DATABASE_URL is not set. Add it to .env — the connection string of your own Postgres ` +
                      `(postgres://user:password@host:5432/database).`,
        );
    }
    if (!/^postgres(ql)?:\/\//.test(url)) {
        throw new Error(`${target.envVar} must start with postgresql:// or postgres://.`);
    }
    return url;
}

async function main() {
    loadDotEnv();

    const args = process.argv.slice(2);
    const dryRun = args.includes("--dry-run");
    const targetArg = args.find((a) => !a.startsWith("--"));

    const target = targetArg ? resolveTarget(targetArg) : await pickTarget();

    console.log(`\nTarget: ${target.label} → db/${target.dirs.join(" + db/")}`);

    await applyMigrations(target.key, connectionStringFor(target), { dryRun, log: (line) => console.log(line) });
}

// Only as a script (`tsx scripts/db/migration.ts`), never on import from a test.
const invokedPath = process.argv[1]?.replace(/\\/g, "/") ?? "";
if (/scripts\/db\/migration(\.ts)?$/.test(invokedPath)) {
    main().catch((error) => {
        console.error("\nMigration failed:", error instanceof Error ? error.message : error);
        process.exit(1);
    });
}
