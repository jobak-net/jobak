import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

import { Client } from "pg";

import { GET as getMe } from "@/app/api/v1/(account)/me/route";
import { GET as getFields } from "@/app/api/v1/(jobs)/job-fields/route";
import { GET as getPreferences, PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import type { AccountStatus } from "@/shared/contracts/account";
import type { JobField } from "@/shared/contracts/job-catalogue";
import type { SavedPreferencesResponse } from "@/shared/contracts/preferences";

import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";

const MIGRATION = readFileSync(join(process.cwd(), "db/supabase/033_titles_and_seniorities.sql"), "utf8");
const PATH = "/api/v1/preferences";

/**
 * 033: newer Software Engineering titles, and `seniorities` beside the single
 * `seniority` column, which production's older code still reads and writes
 * on the shared database.
 */
describe("titles and seniorities (033)", () => {
    const db = useTestDatabase();

    async function sql<T extends object>(text: string, values: unknown[] = []): Promise<T[]> {
        const client = new Client({ connectionString: db.url() });
        await client.connect();
        try {
            return (await client.query<T>(text, values)).rows;
        } finally {
            await client.end();
        }
    }

    async function owner(): Promise<string> {
        return (await call<AccountStatus>(getMe, { path: "/api/v1/me" })).body.user.id;
    }

    async function readLevels(): Promise<unknown> {
        return (await call<SavedPreferencesResponse>(getPreferences, { path: PATH })).body.preferences?.seniorities;
    }

    test("Software Engineering has the new titles", async () => {
        const rows = await sql<{ title: string }>(
            "SELECT title FROM job_titles WHERE field_value = 'software-engineering' ORDER BY sort_order",
        );
        const titles = rows.map((r) => r.title);
        for (const title of ["Forward Deployed Engineer", "AI Automation Engineer"]) {
            assert.ok(titles.includes(title), `${title} missing`);
        }
    });

    test("the new titles are among Software Engineering's suggested chips", async () => {
        const fields = (await call<JobField[]>(getFields, { path: "/api/v1/job-fields" })).body;
        const software = fields.find((f) => f.value === "software-engineering");
        assert.ok(software?.titles.includes("Forward Deployed Engineer"), JSON.stringify(software?.titles));
        assert.ok(software?.titles.includes("AI Automation Engineer"));
        assert.ok(software?.titles.includes("Solutions Architect"), "no existing chip is pushed out");
    });

    test("a save keeps the old column on the list's first level, for older code", async () => {
        const userId = await owner();
        await call(savePreferences, { method: "PUT", path: PATH, body: { ...VALID_PREFERENCES, seniorities: ["mid", "entry"] } });
        const [row] = await sql<{ seniority: string | null; seniorities: string[] }>(
            "SELECT seniority, seniorities FROM user_preferences WHERE user_id = $1",
            [userId],
        );
        assert.deepEqual(row, { seniority: "entry", seniorities: ["entry", "mid"] });

        await call(savePreferences, { method: "PUT", path: PATH, body: { ...VALID_PREFERENCES, seniorities: [] } });
        const [cleared] = await sql<{ seniority: string | null }>("SELECT seniority FROM user_preferences WHERE user_id = $1", [userId]);
        assert.equal(cleared!.seniority, null);
    });

    test("a level older code wrote since is what the new code reads", async () => {
        const userId = await owner();
        await call(savePreferences, { method: "PUT", path: PATH, body: VALID_PREFERENCES });
        await sql("UPDATE user_preferences SET seniority = 'senior' WHERE user_id = $1", [userId]);
        assert.deepEqual(await readLevels(), ["senior"]);
    });

    test("the migration turns each member's one level into a list, and re-running keeps later choices", async () => {
        const userId = await owner();
        await call(savePreferences, { method: "PUT", path: PATH, body: VALID_PREFERENCES });
        // A member as before 033: a level in the old column, no list.
        await sql("UPDATE user_preferences SET seniority = 'lead', seniorities = '{}' WHERE user_id = $1", [userId]);
        await sql(MIGRATION);
        assert.deepEqual(await readLevels(), ["lead"]);

        await call(savePreferences, { method: "PUT", path: PATH, body: { ...VALID_PREFERENCES, seniorities: ["senior", "lead"] } });
        await sql(MIGRATION);
        assert.deepEqual(await readLevels(), ["senior", "lead"]);
    });

    test("the database refuses an unknown level", async () => {
        const userId = await owner();
        await call(savePreferences, { method: "PUT", path: PATH, body: VALID_PREFERENCES });
        await assert.rejects(sql("UPDATE user_preferences SET seniorities = '{principal}' WHERE user_id = $1", [userId]));
    });
});
