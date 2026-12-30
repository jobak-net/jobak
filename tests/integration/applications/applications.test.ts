import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { GET as listApplications } from "@/app/api/v1/(jobs)/applications/route";
import { DELETE as removeApplication, PUT as moveApplication } from "@/app/api/v1/(jobs)/applications/[jobId]/route";
import { GET as listJobs } from "@/app/api/v1/(jobs)/jobs/route";
import { PUT as bookmark } from "@/app/api/v1/(jobs)/jobs/[jobId]/bookmark/route";
import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import { getApplicationsModule } from "@/backend/modules/applications";
import { getPool } from "@/backend/shared/database";
import type { Application, ApplicationStage } from "@/shared/contracts/applications";
import type { Job } from "@/shared/contracts/jobs";

import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";
import { seedJob } from "../../support/jobs";
import { createUser } from "../../support/users";

async function board(): Promise<Application[]> {
    const response = await call<Application[]>(listApplications, { path: "/api/v1/applications" });
    assert.equal(response.status, 200);
    return response.body;
}

function move(jobId: string, stage: ApplicationStage | string) {
    return call<Application & { code?: string }>(moveApplication, {
        method: "PUT",
        path: `/api/v1/applications/${jobId}`,
        params: { jobId },
        body: { stage },
    });
}

function setBookmark(jobId: string, bookmarked: boolean) {
    return call(bookmark, { method: "PUT", path: `/api/v1/jobs/${jobId}/bookmark`, params: { jobId }, body: { bookmarked } });
}

describe("applications", () => {
    useTestDatabase();

    // One database per file, and every call is the same local owner: each
    // test starts from an empty board.
    afterEach(async () => {
        await getPool().query("DELETE FROM user_job_matches");
    });

    test("the board is empty before anything is bookmarked", async () => {
        await seedJob();
        assert.deepEqual(await board(), []);
    });

    test("a bookmarked job is on the board as saved", async () => {
        const job = await seedJob({ title: "Frontend Engineer", company: "Acme" });
        await setBookmark(job.id, true);

        const cards = await board();
        assert.equal(cards.length, 1);
        assert.equal(cards[0]!.jobId, job.id);
        assert.equal(cards[0]!.stage, "saved");
        assert.equal(cards[0]!.title, "Frontend Engineer");
        assert.equal(cards[0]!.company, "Acme");
        assert.equal(cards[0]!.appliedAt, null);
    });

    test("moving on keeps the first applied time and updates the move time", async () => {
        const job = await seedJob();
        await setBookmark(job.id, true);

        const applied = await move(job.id, "applied");
        assert.equal(applied.status, 200);
        assert.equal(applied.body.stage, "applied");
        assert.ok(applied.body.appliedAt, "applied time set");
        assert.ok(applied.body.stageChangedAt, "move time set");

        await new Promise((resolve) => setTimeout(resolve, 20));
        const interviewing = await move(job.id, "interviewing");
        assert.equal(interviewing.body.stage, "interviewing");
        assert.equal(interviewing.body.appliedAt, applied.body.appliedAt);
        assert.ok(Date.parse(interviewing.body.stageChangedAt!) > Date.parse(applied.body.stageChangedAt!));
    });

    test("a job moved past saved can be tracked without a bookmark first", async () => {
        const job = await seedJob();
        const applied = await move(job.id, "applied");
        assert.equal(applied.status, 200);
        assert.deepEqual((await board()).map((card) => card.stage), ["applied"]);
    });

    test("removing the bookmark of a job with a stage leaves it on the board", async () => {
        const job = await seedJob();
        await move(job.id, "interviewing");
        await setBookmark(job.id, false);

        const cards = await board();
        assert.equal(cards.length, 1);
        assert.equal(cards[0]!.stage, "interviewing");
    });

    test("back to saved, then unbookmarked, takes it off the board", async () => {
        const job = await seedJob();
        await move(job.id, "offer");
        const saved = await move(job.id, "saved");
        assert.equal(saved.body.stage, "saved");
        assert.equal((await board()).length, 1);

        await setBookmark(job.id, false);
        assert.deepEqual(await board(), []);
    });

    test("DELETE clears the stage and the bookmark", async () => {
        const job = await seedJob({ title: "Senior Software Developer" });
        await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });
        await setBookmark(job.id, true);
        await move(job.id, "applied");

        const removed = await call<{ removed: boolean }>(removeApplication, {
            method: "DELETE",
            path: `/api/v1/applications/${job.id}`,
            params: { jobId: job.id },
        });
        assert.equal(removed.status, 200);
        assert.deepEqual(removed.body, { removed: true });
        assert.deepEqual(await board(), []);

        const jobs = await call<Job[]>(listJobs, { path: "/api/v1/jobs" });
        assert.equal(jobs.body.find((j) => j.id === job.id)?.bookmarked, false);
    });

    test("an application outlives its posting", async () => {
        const job = await seedJob({ isActive: false });
        await move(job.id, "closed");
        assert.deepEqual((await board()).map((card) => card.jobId), [job.id]);
    });

    test("the most recently moved card comes first", async () => {
        const first = await seedJob({ title: "First" });
        const second = await seedJob({ title: "Second" });
        await move(first.id, "applied");
        await new Promise((resolve) => setTimeout(resolve, 20));
        await move(second.id, "applied");
        assert.deepEqual((await board()).map((card) => card.title), ["Second", "First"]);
    });

    test("another member's applications never appear", async () => {
        const job = await seedJob();
        const other = await createUser("test:other");
        await getApplicationsModule().move.execute(other, job.id, "applied");

        assert.deepEqual(await board(), []);
        assert.equal((await getApplicationsModule().list.execute(other)).length, 1);
    });

    test("an unknown job is 404 not-found", async () => {
        const id = "00000000-0000-4000-8000-000000000000";
        const response = await move(id, "applied");
        assert.equal(response.status, 404);
        assert.equal(response.body.code, "not-found");
    });

    test("a stage that isn't one of the five is 400 validation", async () => {
        const job = await seedJob();
        const response = await move(job.id, "hired");
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });

    test("a non-uuid job id is 400 validation", async () => {
        const response = await move("nope", "applied");
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });
});
