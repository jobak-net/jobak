import assert from "node:assert/strict";
import { test } from "node:test";

import type { Job } from "@/shared/contracts/jobs";

import { hasUnscored } from "@/frontend/modules/job-search/lib/unscored";

const job = (score: number | null) => ({ id: String(Math.random()), score }) as Job;

test("sample jobs never trigger scoring", () => {
    assert.equal(hasUnscored([job(null)], true), false);
});

test("no unscored jobs: nothing to do, even with a score of 0", () => {
    assert.equal(hasUnscored([job(0), job(91)], false), false);
});

test("any job without a score means there is something to score", () => {
    assert.equal(hasUnscored([job(80), job(null)], false), true);
});

test("an empty list has nothing to score", () => {
    assert.equal(hasUnscored([], false), false);
});
