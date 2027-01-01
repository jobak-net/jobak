import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET as listJobs } from "@/app/api/v1/(jobs)/jobs/route";
import { PUT as bookmark } from "@/app/api/v1/(jobs)/jobs/[jobId]/bookmark/route";
import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import type { Job } from "@/shared/contracts/jobs";

import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";
import { seedJob } from "../../support/jobs";

describe("job search", () => {
    useTestDatabase();

    test("GET /jobs is empty before any preferences", async () => {
        await seedJob();
        const response = await call<Job[]>(listJobs, { path: "/api/v1/jobs" });
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, []);
    });

    test("GET /jobs lists a job matching the saved titles, and a bookmark sticks", async () => {
        const job = await seedJob({ title: "Senior Software Developer" });
        await seedJob({ title: "Pastry Chef" });
        await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });

        const listed = await call<Job[]>(listJobs, { path: "/api/v1/jobs" });
        assert.ok(listed.body.some((j) => j.id === job.id), "the matching job is listed");
        assert.ok(!listed.body.some((j) => j.title === "Pastry Chef"), "a non-matching job is not");

        const marked = await call(bookmark, {
            method: "PUT",
            path: `/api/v1/jobs/${job.id}/bookmark`,
            params: { jobId: job.id },
            body: { bookmarked: true },
        });
        assert.equal(marked.status, 200);
        const again = await call<Job[]>(listJobs, { path: "/api/v1/jobs" });
        assert.equal(again.body.find((j) => j.id === job.id)?.bookmarked, true);
    });

    test("GET /jobs reports the contract type as unknown, since no source collects it", async () => {
        const job = await seedJob({ title: "Senior Software Developer" });
        await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });

        const listed = await call<Job[]>(listJobs, { path: "/api/v1/jobs" });
        const found = listed.body.find((j) => j.id === job.id);
        assert.ok(found, "the matching job is listed");
        assert.equal(found.type, null);
    });

    test("a job with no workplace counts as on-site, as the board shows it", async () => {
        const job = await seedJob({ title: "Senior Software Developer", jobType: null });

        // Worldwide is remote-only (020), so on-site needs a country; the job has no region, which any country keeps.
        const saved = await call(savePreferences, {
            method: "PUT",
            path: "/api/v1/preferences",
            body: { ...VALID_PREFERENCES, location: { worldwide: false, countries: ["EG"] }, workModes: ["remote", "on-site"] },
        });
        assert.equal(saved.status, 200);
        const onSite = await call<Job[]>(listJobs, { path: "/api/v1/jobs" });
        assert.equal(onSite.body.find((j) => j.id === job.id)?.workplace, "onsite", "listed for someone open to on-site");

        await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });
        const remoteOnly = await call<Job[]>(listJobs, { path: "/api/v1/jobs" });
        assert.ok(!remoteOnly.body.some((j) => j.id === job.id), "hidden from someone who wants remote only");
    });

    test("bookmarking an unknown job is 404 not-found", async () => {
        const id = "00000000-0000-4000-8000-000000000000";
        const response = await call<{ code: string }>(bookmark, {
            method: "PUT",
            path: `/api/v1/jobs/${id}/bookmark`,
            params: { jobId: id },
            body: { bookmarked: true },
        });
        assert.equal(response.status, 404);
        assert.equal(response.body.code, "not-found");
    });

    test("a non-uuid jobId is 400 validation", async () => {
        const response = await call<{ code: string }>(bookmark, {
            method: "PUT",
            path: "/api/v1/jobs/nope/bookmark",
            params: { jobId: "nope" },
            body: { bookmarked: true },
        });
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });
});
