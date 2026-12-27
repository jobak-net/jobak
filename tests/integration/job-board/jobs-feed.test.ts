import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { GET as feed } from "@/app/api/v1/(public)/jobs/feed/route";
import { getPool } from "@/backend/shared/database";
import type { JobsFeedPage } from "@/shared/contracts/jobs-feed";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";
import { seedJob } from "../../support/jobs";

const PATH = "/api/v1/jobs/feed";

describe("jobs feed (public, for self-hosted installs)", () => {
    useTestDatabase();
    const previous = process.env.JOBS_FEED_ENABLED;

    before(() => {
        process.env.JOBS_FEED_ENABLED = "true";
    });
    after(() => {
        if (previous === undefined) delete process.env.JOBS_FEED_ENABLED;
        else process.env.JOBS_FEED_ENABLED = previous;
    });

    const page = (query = "") => call<JobsFeedPage & { code?: string }>(feed, { path: `${PATH}${query}` });

    async function clearJobs(): Promise<void> {
        await getPool().query("DELETE FROM user_job_matches");
        await getPool().query("DELETE FROM jobs");
    }

    test("the feed lists jobs oldest change first, with source name and country code", async () => {
        await clearJobs();
        const first = await seedJob({ title: "First" });
        await new Promise((resolve) => setTimeout(resolve, 10));
        const second = await seedJob({ title: "Second" });
        await getPool().query(
            `UPDATE jobs SET source_id = (SELECT id FROM sources WHERE name = 'wuzzuf'),
                             region_id = (SELECT id FROM regions WHERE country_code = 'EG' LIMIT 1)
              WHERE id = $1`,
            [first.id],
        );
        // That update moved `first`'s updated_at past `second`'s.
        const response = await page();
        assert.equal(response.status, 200);
        assert.deepEqual(response.body.jobs.map((j) => j.title), ["Second", "First"]);
        const moved = response.body.jobs[1]!;
        assert.equal(moved.source, "wuzzuf");
        assert.equal(moved.countryCode, "EG");
        assert.ok(!("id" in moved), "an install's job ids stay inside it");
        assert.equal(second.id.length > 0, true);
    });

    test("following next pages through every job exactly once", async () => {
        await clearJobs();
        for (let i = 0; i < 5; i++) await seedJob({ title: `Paged ${i}` });

        const seen: string[] = [];
        const sizes: number[] = [];
        let since = "";
        for (let guard = 0; guard < 10; guard++) {
            const response = await page(`?limit=2${since ? `&since=${since}` : ""}`);
            assert.equal(response.status, 200);
            sizes.push(response.body.jobs.length);
            seen.push(...response.body.jobs.map((j) => j.applyUrl));
            if (!response.body.hasMore) {
                assert.ok(response.body.next, "the last page still says where it ended");
                break;
            }
            since = response.body.next!;
        }
        assert.deepEqual(sizes, [2, 2, 1]);
        assert.equal(new Set(seen).size, 5);
    });

    test("an empty page has no next", async () => {
        await clearJobs();
        const response = await page();
        assert.deepEqual(response.body, { jobs: [], next: null, hasMore: false });
    });

    test("inactive jobs are included", async () => {
        await clearJobs();
        await seedJob({ title: "Closed", isActive: false });
        const response = await page();
        assert.equal(response.body.jobs[0]?.isActive, false);
    });

    test("descriptions are sanitised", async () => {
        await clearJobs();
        const job = await seedJob({ title: "Scripted" });
        await getPool().query(`UPDATE jobs SET description = '<p>Hi</p><script>alert(1)</script>' WHERE id = $1`, [job.id]);
        const response = await page();
        assert.ok(!response.body.jobs[0]!.description!.includes("<script"));
    });

    test("limit above 500 is 400 validation", async () => {
        const response = await page("?limit=501");
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });

    test("a tampered cursor is 400 validation", async () => {
        const response = await page("?since=not-a-cursor");
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });

    test("the feed is 404 when JOBS_FEED_ENABLED is not true", async () => {
        process.env.JOBS_FEED_ENABLED = "false";
        try {
            const response = await page();
            assert.equal(response.status, 404);
            assert.equal(response.body.code, "not-found");
        } finally {
            process.env.JOBS_FEED_ENABLED = "true";
        }
    });
});
