import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";

import { GET as list } from "@/app/api/v1/(public)/job-board/route";
import { GET as getOne } from "@/app/api/v1/(public)/job-board/[slug]/route";
import { GET as feed } from "@/app/api/v1/(public)/jobs/feed/route";
import { getJobBoardModule } from "@/backend/modules/job-board";
import { UnauthorizedError } from "@/backend/shared/exceptions";
import { getPool } from "@/backend/shared/database";
import type { JobBoardPage, PublicJob } from "@/shared/contracts/job-board";
import type { JobsFeedPage } from "@/shared/contracts/jobs-feed";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";
import { seedJob, type SeededJob } from "../../support/jobs";

/**
 * Jobs members contributed (`origin = 'member'`, 035) are for signed-in
 * members: the public board hides and counts them, a job page asks the
 * visitor to sign in, and the self-hosters' feed leaves them out.
 *
 * Auth is off in tests (every route call is the signed-in owner), so the
 * signed-out side is checked through the module's use cases.
 */
describe("job board: member jobs", () => {
    useTestDatabase();

    afterEach(async () => {
        await getPool().query("DELETE FROM jobs");
    });

    async function memberJob(title: string, company = "Member Co"): Promise<SeededJob> {
        const job = await seedJob({ title, company });
        await getPool().query("UPDATE jobs SET origin = 'member' WHERE id = $1", [job.id]);
        return job;
    }

    const query = { region: "remote", workplace: "all", q: "Analyst", category: "all", page: 1, limit: 24 } as const;

    test("signed out, the board leaves member jobs out and counts them", async () => {
        const collected = await seedJob({ title: "Data Analyst", company: "Collected Co" });
        const member = await memberJob("Data Analyst");
        await memberJob("Chef");

        const page = await getJobBoardModule().list.execute(query, { signedIn: false });
        const slugs = page.jobs.map((job) => job.slug);
        assert.ok(slugs.includes(collected.publicSlug));
        assert.ok(!slugs.includes(member.publicSlug));
        assert.equal(page.total, 1);
        assert.equal(page.hiddenMemberJobs, 1, "only the member job matching the same filters is counted");
    });

    test("signed in, the board shows them, marked as found by a member", async () => {
        const collected = await seedJob({ title: "Data Analyst", company: "Collected Co" });
        const member = await memberJob("Data Analyst");

        const response = await call<JobBoardPage>(list, { path: "/api/v1/job-board?region=remote&q=Analyst" });
        assert.equal(response.status, 200);
        const cards = new Map(response.body.jobs.map((job) => [job.slug, job]));
        assert.equal(cards.get(member.publicSlug)?.foundByMember, true);
        assert.equal(cards.get(collected.publicSlug)?.foundByMember, false);
        assert.equal(response.body.total, 2);
        assert.equal(response.body.hiddenMemberJobs, 0);
    });

    test("signed out, a member job's page asks to sign in", async () => {
        const member = await memberJob("QA Engineer");
        await assert.rejects(getJobBoardModule().get.execute(member.publicSlug, { signedIn: false }), UnauthorizedError);
    });

    test("signed out, a collected job's page still opens", async () => {
        const collected = await seedJob({ title: "QA Engineer" });
        const job = await getJobBoardModule().get.execute(collected.publicSlug, { signedIn: false });
        assert.equal(job.foundByMember, false);
    });

    test("signed in, a member job's page opens", async () => {
        const member = await memberJob("QA Engineer");
        const response = await call<PublicJob>(getOne, {
            path: `/api/v1/job-board/${member.publicSlug}`,
            params: { slug: member.publicSlug },
        });
        assert.equal(response.status, 200);
        assert.equal(response.body.foundByMember, true);
    });

    describe("the jobs feed", () => {
        const previous = process.env.JOBS_FEED_ENABLED;
        before(() => {
            process.env.JOBS_FEED_ENABLED = "true";
        });
        after(() => {
            if (previous === undefined) delete process.env.JOBS_FEED_ENABLED;
            else process.env.JOBS_FEED_ENABLED = previous;
        });

        test("leaves member jobs out", async () => {
            await seedJob({ title: "Collected Feed Job" });
            await memberJob("Member Feed Job");
            const response = await call<JobsFeedPage>(feed, { path: "/api/v1/jobs/feed" });
            const titles = response.body.jobs.map((job) => job.title);
            assert.ok(titles.includes("Collected Feed Job"));
            assert.ok(!titles.includes("Member Feed Job"));
        });
    });
});
