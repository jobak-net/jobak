import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { GET as getMe } from "@/app/api/v1/(account)/me/route";
import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import { getPool } from "@/backend/shared/database";
import type { AccountStatus } from "@/shared/contracts/account";

import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";
import { seedJob } from "../../support/jobs";
import { createUser } from "../../support/users";

/**
 * 034: `new_matching_jobs(user, since)`, the bell's count, must agree with
 * `match_candidate_jobs` (012) on what "matching" means, and the settings
 * table stays out of the browser roles' reach.
 */
describe("notifications (034)", () => {
    useTestDatabase();

    afterEach(async () => {
        await getPool().query("DELETE FROM user_job_matches");
        await getPool().query("DELETE FROM jobs");
    });

    async function owner(): Promise<string> {
        return (await call<AccountStatus>(getMe, { path: "/api/v1/me" })).body.user.id;
    }

    async function savePrefs(): Promise<void> {
        const response = await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });
        assert.equal(response.status, 200);
    }

    async function newIds(userId: string, since: string): Promise<string[]> {
        const result = await getPool().query<{ id: string }>("SELECT id FROM new_matching_jobs($1, $2::timestamptz)", [
            userId,
            since,
        ]);
        return result.rows.map((row) => row.id);
    }

    test("agrees with match_candidate_jobs", async () => {
        await savePrefs();
        const userId = await owner();
        const match = await seedJob({ title: "Software Developer" });
        await seedJob({ title: "Chef" });
        await seedJob({ title: "Software Developer", jobType: "onsite" });
        await seedJob({ title: "Software Developer", isActive: false });

        const candidates = await getPool().query<{ id: string }>("SELECT id FROM match_candidate_jobs($1, 1000)", [userId]);
        const fresh = await newIds(userId, "-infinity");

        assert.deepEqual(new Set(fresh), new Set(candidates.rows.map((row) => row.id)));
        assert.deepEqual(fresh, [match.id]);
    });

    test("both use the dashboard's rules: its title match, and no workplace counts as on-site", async () => {
        const saved = await call(savePreferences, {
            method: "PUT",
            path: "/api/v1/preferences",
            body: {
                ...VALID_PREFERENCES,
                jobTitles: ["Frontend Engineer"],
                location: { worldwide: false, countries: ["EG"] },
                workModes: ["remote", "on-site"],
            },
        });
        assert.equal(saved.status, 200);
        const userId = await owner();
        const frontEnd = await seedJob({ title: "Front-End Developer" });
        const unknownWorkplace = await seedJob({ title: "Senior Frontend Developer", jobType: null });
        await seedJob({ title: "Engineer" }); // the old reverse match: a bare "Engineer" is no "Frontend Engineer"
        await seedJob({ title: "Backend Developer" });

        const candidates = await getPool().query<{ id: string }>("SELECT id FROM match_candidate_jobs($1, 1000)", [userId]);
        const fresh = await newIds(userId, "-infinity");

        const expected = new Set([frontEnd.id, unknownWorkplace.id]);
        assert.deepEqual(new Set(candidates.rows.map((row) => row.id)), expected, "the scorer's candidates");
        assert.deepEqual(new Set(fresh), expected, "the bell's new jobs");
    });

    test("only jobs first seen after since, newest first", async () => {
        await savePrefs();
        const userId = await owner();
        const old = await seedJob({ title: "Software Developer" });
        const recent = await seedJob({ title: "Senior Software Developer" });
        const newest = await seedJob({ title: "Software Developer II" });
        await getPool().query("UPDATE jobs SET created_at = now() - interval '2 hours' WHERE id = $1", [old.id]);
        await getPool().query("UPDATE jobs SET created_at = now() - interval '10 minutes' WHERE id = $1", [recent.id]);

        assert.deepEqual(
            await newIds(userId, new Date(Date.now() - 60 * 60 * 1000).toISOString()),
            [newest.id, recent.id],
        );
    });

    test("skips jobs already in the member's matches", async () => {
        await savePrefs();
        const userId = await owner();
        const bookmarked = await seedJob({ title: "Software Developer" });
        const fresh = await seedJob({ title: "Software Developer" });
        await getPool().query("INSERT INTO user_job_matches (user_id, job_id, is_bookmarked) VALUES ($1, $2, true)", [
            userId,
            bookmarked.id,
        ]);

        assert.deepEqual(await newIds(userId, "-infinity"), [fresh.id]);
    });

    test("no preferences, no rows", async () => {
        await seedJob({ title: "Software Developer" });
        const stranger = await createUser("user_no_preferences");
        assert.deepEqual(await newIds(stranger, "-infinity"), []);
    });

    test("jobs has a plain created_at index for the bell's since filter", async () => {
        // 009's created_at index is partial (the LinkedIn queue's unposted jobs),
        // so without this one every bell check would scan the whole pool.
        const result = await getPool().query<{ indexdef: string }>(
            "SELECT indexdef FROM pg_indexes WHERE tablename = 'jobs' AND indexdef LIKE '%(created_at%' AND indexdef NOT LIKE '% WHERE %'",
        );
        assert.equal(result.rows.length, 1, "one unconditional index on jobs(created_at)");
    });

    test("the settings table is out of the browser roles' reach", async () => {
        const result = await getPool().query<{ anon: boolean; authenticated: boolean }>(
            `SELECT has_table_privilege('anon', 'notification_settings', 'SELECT') AS anon,
                    has_table_privilege('authenticated', 'notification_settings', 'SELECT') AS authenticated`,
        );
        assert.deepEqual(result.rows[0], { anon: false, authenticated: false });
    });
});
