import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

import { Client } from "pg";

import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import { GET as getMe } from "@/app/api/v1/(account)/me/route";
import type { AccountStatus } from "@/shared/contracts/account";

import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";

const MIGRATION = readFileSync(join(process.cwd(), "db/supabase/030_retire_groq_key_column.sql"), "utf8");

/**
 * 030: the single-provider `groq_api_key_encrypted` column (001) goes, after
 * any key stored only there is copied into `ai_keys_encrypted`.
 */
describe("retiring groq_api_key_encrypted", () => {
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

    async function ownerWithPreferences(): Promise<string> {
        const id = (await call<AccountStatus>(getMe, { path: "/api/v1/me" })).body.user.id;
        await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });
        return id;
    }

    test("the column is gone after the migrations", async () => {
        const rows = await withClient((client) =>
            client.query(
                "SELECT 1 FROM information_schema.columns WHERE table_name = 'user_preferences' AND column_name = 'groq_api_key_encrypted'",
            ),
        );
        assert.equal(rows.rowCount, 0);
    });

    test("a key stored only in the old column moves to ai_keys_encrypted; one in both keeps the new value", async () => {
        const userId = await ownerWithPreferences();
        await withClient(async (client) => {
            await client.query("BEGIN");
            try {
                // The state before 030: the old column, holding a key the new one lacks.
                await client.query("ALTER TABLE user_preferences ADD COLUMN groq_api_key_encrypted TEXT");
                await client.query(
                    `UPDATE user_preferences
                        SET groq_api_key_encrypted = 'iv:only-old', ai_keys_encrypted = '{"openai":"iv:openai"}'::jsonb, ai_providers = '{openai}'
                      WHERE user_id = $1`,
                    [userId],
                );
                await client.query(MIGRATION);

                const moved = await client.query<{ keys: Record<string, string>; providers: string[] }>(
                    "SELECT ai_keys_encrypted AS keys, ai_providers AS providers FROM user_preferences WHERE user_id = $1",
                    [userId],
                );
                assert.deepEqual(moved.rows[0]!.keys, { openai: "iv:openai", groq: "iv:only-old" });
                assert.deepEqual(moved.rows[0]!.providers, ["openai"], "the preferred order is left alone");

                // A key in both columns: the newer column wins.
                await client.query("ALTER TABLE user_preferences ADD COLUMN groq_api_key_encrypted TEXT");
                await client.query(
                    `UPDATE user_preferences SET groq_api_key_encrypted = 'iv:stale', ai_keys_encrypted = '{"groq":"iv:current"}'::jsonb WHERE user_id = $1`,
                    [userId],
                );
                await client.query(MIGRATION);
                const kept = await client.query<{ keys: Record<string, string> }>(
                    "SELECT ai_keys_encrypted AS keys FROM user_preferences WHERE user_id = $1",
                    [userId],
                );
                assert.deepEqual(kept.rows[0]!.keys, { groq: "iv:current" });
            } finally {
                await client.query("ROLLBACK");
            }
        });
    });

    test("running it again, with the column already gone, changes nothing", async () => {
        await withClient((client) => client.query(MIGRATION));
    });
});
