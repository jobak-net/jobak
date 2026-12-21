/**
 * The databases tests run against, and the rules that keep them away from real
 * data. Guide: docs/technical/operations/testing.md
 *
 *  - `TEST_DATABASE_URL` names the server (default: the compose service).
 *  - `buildTemplate()` makes `jobak_template_test`: the compat file plus every
 *    migration, applied once per run (`run.mjs` calls it through prepare.ts).
 *  - `useTestDatabase()` gives each test file its own copy of the template,
 *    points `DATABASE_URL` at it, and drops it afterwards.
 *  - Every database created or used must be named `…_test`; anything else
 *    throws before a query runs.
 */
import { randomBytes } from "node:crypto";
import { after, before } from "node:test";

import { Client } from "pg";

import { getPool } from "@/backend/shared/database";

import { applyMigrations } from "../../scripts/db/migration";

import { assertTestDatabaseUrl, serverUrl, testServerUrl } from "./test-database-url";

export { assertTestDatabaseUrl, DEFAULT_TEST_DATABASE_URL, serverUrl } from "./test-database-url";

export const TEMPLATE_DB = "jobak_template_test";

async function withAdmin<T>(run: (client: Client) => Promise<T>): Promise<T> {
    const client = new Client({ connectionString: testServerUrl(), connectionTimeoutMillis: 5_000 });
    await client.connect();
    try {
        return await run(client);
    } finally {
        await client.end();
    }
}

async function databaseExists(name: string): Promise<boolean> {
    return withAdmin(async (client) => {
        const result = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
        return result.rowCount === 1;
    });
}

export async function dropDatabase(name: string): Promise<void> {
    serverUrl(name); // the name check
    await withAdmin((client) => client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`));
}

/** Creates `name` as a copy of the template (a file copy: fast, and no migrations re-run). */
export async function createFromTemplate(name: string): Promise<string> {
    const url = serverUrl(name);
    await withAdmin(async (client) => {
        // Parallel copies of one template can briefly collide; retry a few times.
        for (let attempt = 1; ; attempt++) {
            try {
                await client.query(`CREATE DATABASE "${name}" TEMPLATE "${TEMPLATE_DB}"`);
                return;
            } catch (error) {
                const busy = error instanceof Error && /being accessed by other users/.test(error.message);
                if (!busy || attempt === 5) throw error;
                await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
            }
        }
    });
    return url;
}

/** Rebuilds `jobak_template_test` from db/postgres + db/supabase. */
export async function buildTemplate(): Promise<void> {
    await dropDatabase(TEMPLATE_DB);
    await withAdmin((client) => client.query(`CREATE DATABASE "${TEMPLATE_DB}"`));
    await applyMigrations("postgres", serverUrl(TEMPLATE_DB));
}

/**
 * Gives the calling test file its own database, a copy of the template, for
 * its whole run. App code reaches it through `DATABASE_URL` as usual.
 */
export function useTestDatabase(): { url(): string } {
    const name = `jobak_${randomBytes(4).toString("hex")}_test`;
    let url: string | undefined;

    before(async () => {
        // A single file run from the debugger: build the template if no run has.
        if (!(await databaseExists(TEMPLATE_DB))) await buildTemplate();
        url = await createFromTemplate(name);
        delete process.env.SUPABASE_DB_URL;
        process.env.DATABASE_URL = url;
        assertTestDatabaseUrl(process.env.DATABASE_URL, "DATABASE_URL");
    });

    after(async () => {
        await getPool().end();
        await dropDatabase(name);
    });

    return {
        url() {
            if (!url) throw new Error("The test database exists only inside tests (after `before`).");
            return url;
        },
    };
}
