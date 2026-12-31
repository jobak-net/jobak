import assert from "node:assert/strict";
import { test } from "node:test";

import { networkFailure } from "@/frontend/shared/api/fetch-result";
import { jobLookupFrom } from "@/frontend/modules/job-board/lib/job-lookup";
import type { PublicJob } from "@/shared/contracts/job-board";

const JOB = { slug: "frontend-engineer-acme-1234abcd", title: "Frontend Engineer" } as PublicJob;

test("a job the API returns is found", () => {
    assert.deepEqual(jobLookupFrom({ kind: "ok", data: JOB }), { kind: "found", job: JOB });
});

test("a 404 means the job has closed or was taken down", () => {
    assert.deepEqual(jobLookupFrom({ kind: "failed", status: 404, code: "not-found", message: "" }), { kind: "gone" });
});

test("any other failure is not proof the job is gone", () => {
    assert.deepEqual(jobLookupFrom({ kind: "failed", status: 503, code: "service-unavailable", message: "" }), {
        kind: "unavailable",
    });
    assert.deepEqual(jobLookupFrom(networkFailure()), { kind: "unavailable" });
});

test("a 401 means a job a member found, asked for signed out", () => {
    assert.deepEqual(jobLookupFrom({ kind: "unauthorized", code: "unauthorized", message: "" }), { kind: "members-only" });
});
