import assert from "node:assert/strict";
import { test } from "node:test";

import { contractLabel } from "@/frontend/modules/job-search/lib/contract-label";

test("a known contract type reads as words", () => {
    assert.equal(contractLabel("full-time"), "Full time");
    assert.equal(contractLabel("part-time"), "Part time");
    assert.equal(contractLabel("freelance"), "Freelance");
    assert.equal(contractLabel("contract"), "Contract");
});

test("an unknown contract type has no label, so the card shows no chip", () => {
    assert.equal(contractLabel(null), null);
});
