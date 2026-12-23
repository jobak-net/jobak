import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET as list } from "@/app/api/v1/(public)/job-board/route";
import { GET as getOne } from "@/app/api/v1/(public)/job-board/[slug]/route";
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
