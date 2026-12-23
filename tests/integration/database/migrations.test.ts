import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import { Client } from "pg";

import { applyMigrations, migrationFiles } from "../../../scripts/db/migration";
import { useTestDatabase } from "../../support/database";

describe("migrations on plain Postgres", () => {
    const db = useTestDatabase();

    async function withClient<T>(run: (client: Client) => Promise<T>): Promise<T> {
        const client = new Client({ connectionString: db.url() });
        await client.connect();
        try {
            return await run(client);
        } finally {
            await client.end();
        }
    }

    test("every migration is recorded", async () => {
        const counts = await withClient((client) =>
            client.query<{ n: number }>(
                "SELECT (SELECT count(*) FROM _migrations) + (SELECT count(*) FROM _seed_migrations) AS n",
            ),
        );
        assert.equal(Number(counts.rows[0]!.n), migrationFiles("postgres").tracked.length);
    });

    test("re-applying is a no-op", async () => {
        const result = await applyMigrations("postgres", db.url());
        assert.deepEqual(result.applied, []);
    });

    test("the compat file refuses Supabase", async () => {
        const compat = readFileSync(join(process.cwd(), "db/postgres/000_supabase_compat.sql"), "utf8");
        await withClient(async (client) => {
            await client.query("BEGIN");
            try {
                await client.query("CREATE ROLE supabase_admin NOLOGIN");
                await assert.rejects(client.query(compat), /looks like Supabase/);
            } finally {
                await client.query("ROLLBACK");
            }
        });
    });

    test("applyMigrations names the failing file", async () => {
        const root = mkdtempSync(join(tmpdir(), "jobak-db-"));
        try {
            cpSync(join(process.cwd(), "db"), root, { recursive: true });
            writeFileSync(join(root, "supabase", "999_bad.sql"), "SELECT * FROM no_such_table;");
            await assert.rejects(applyMigrations("postgres", db.url(), { dbRoot: root }), /999_bad\.sql/);
        } finally {
            rmSync(root, { recursive: true, force: true });
        }
    });
});
