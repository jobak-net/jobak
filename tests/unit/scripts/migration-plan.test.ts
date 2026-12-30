import assert from "node:assert/strict";
import { describe, test } from "node:test";

describe("migration runner", () => {
    test("importing the module doesn't run the CLI", async () => {
        const calls: string[] = [];
        const { exit } = process;
        const { log, error } = console;
        process.exit = ((code?: number) => {
            calls.push(`exit ${code}`);
        }) as typeof process.exit;
        console.log = (...args: unknown[]) => calls.push(`log ${args.join(" ")}`);
        console.error = (...args: unknown[]) => calls.push(`error ${args.join(" ")}`);
        try {
            await import("../../../scripts/db/migration");
            await new Promise((resolve) => setTimeout(resolve, 50));
        } finally {
            process.exit = exit;
            console.log = log;
            console.error = error;
        }
        assert.deepEqual(calls, []);
    });

    test("postgres runs the compat file first", async () => {
        const { migrationFiles } = await import("../../../scripts/db/migration");
        assert.equal(migrationFiles("postgres").untracked[0], "postgres/000_supabase_compat.sql");
    });

    test("postgres tracks the supabase history", async () => {
        const { migrationFiles } = await import("../../../scripts/db/migration");
        const postgres = migrationFiles("postgres");
        assert.equal(postgres.tracked[0], "supabase/001_initial_schema.sql");
        assert.deepEqual(postgres.tracked, migrationFiles("supabase").tracked);
    });

    test("supabase never runs the compat file", async () => {
        const { migrationFiles } = await import("../../../scripts/db/migration");
        const supabase = migrationFiles("supabase");
        assert.deepEqual(supabase.untracked, ["supabase/000_migrations_table.sql", "supabase/000_seed_migrations_table.sql"]);
        assert.ok([...supabase.untracked, ...supabase.tracked].every((file) => !file.startsWith("postgres/")));
    });
});
