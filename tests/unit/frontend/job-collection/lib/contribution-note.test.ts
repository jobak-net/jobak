import assert from "node:assert/strict";
import { test } from "node:test";

import { contributionNote } from "@/frontend/modules/job-collection/lib/contribution-note";

test("says how many new jobs went into the shared pool", () => {
    assert.equal(contributionNote(23), "Added 23 new jobs to the shared pool.");
    assert.equal(contributionNote(1), "Added 1 new job to the shared pool.");
});

test("says nothing when none were new", () => {
    assert.equal(contributionNote(0), null);
});
