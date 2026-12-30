import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET as list } from "@/app/api/v1/(public)/job-board/route";
import { GET as getOne } from "@/app/api/v1/(public)/job-board/[slug]/route";
import { getPool } from "@/backend/shared/database";
import type { JobBoardPage, PublicJob } from "@/shared/contracts/job-board";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";
import { seedJob } from "../../support/jobs";

describe("job board (public)", () => {
    useTestDatabase();

    test("GET /job-board lists an active remote job, not an inactive one", async () => {
        const live = await seedJob({ title: "Data Analyst", company: "Visible Co" });
        const gone = await seedJob({ title: "Data Analyst", company: "Closed Co", isActive: false });
        const response = await call<JobBoardPage>(list, { path: "/api/v1/job-board?region=remote" });
        assert.equal(response.status, 200);
        const text = JSON.stringify(response.body);
        assert.ok(text.includes(live.publicSlug), "the active job is listed");
        assert.ok(!text.includes(gone.publicSlug), "the inactive job is not");
    });

    test("GET /job-board/[slug] answers it", async () => {
        const job = await seedJob({ title: "QA Engineer", company: "Slug Co" });
        const response = await call<PublicJob>(getOne, { path: `/api/v1/job-board/${job.publicSlug}`, params: { slug: job.publicSlug } });
        assert.equal(response.status, 200);
        assert.equal(response.body.title, "QA Engineer");
    });

    // Owner's rule: public copy never names a third-party job platform. The
    // board's API doesn't carry the source at all, so no page can show it.
    // (The self-hosted jobs feed keeps it: imports need it.)
    test("the board and a job's page don't name the source", async () => {
        const job = await seedJob({ title: "Platform Analyst", company: "Sourced Co" });
        const { rows } = await getPool().query<{ display_name: string }>(
            `UPDATE jobs SET source_id = (SELECT id FROM sources WHERE display_name IS NOT NULL ORDER BY id LIMIT 1)
              WHERE id = $1
          RETURNING (SELECT display_name FROM sources WHERE id = jobs.source_id)`,
            [job.id],
        );
        const sourceName = rows[0]!.display_name;

        const page = await call<JobBoardPage>(list, { path: "/api/v1/job-board?region=remote&q=Platform%20Analyst" });
        const card = page.body.jobs.find((entry) => entry.slug === job.publicSlug);
        assert.ok(card, "the job is listed");
        assert.ok(!("source" in card), "a card has no source");

        const one = await call<PublicJob>(getOne, { path: `/api/v1/job-board/${job.publicSlug}`, params: { slug: job.publicSlug } });
        assert.ok(!("source" in one.body), "a job's page has no source");
        assert.ok(!JSON.stringify([card, one.body]).includes(sourceName), `"${sourceName}" appears nowhere`);
    });

    test("an unknown slug is 404 not-found", async () => {
        const response = await call<{ code: string }>(getOne, { path: "/api/v1/job-board/no-such-job", params: { slug: "no-such-job" } });
        assert.equal(response.status, 404);
        assert.equal(response.body.code, "not-found");
    });

    test("an unknown region filter is 400 validation", async () => {
        const response = await call<{ code: string }>(list, { path: "/api/v1/job-board?region=atlantis" });
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });
});
