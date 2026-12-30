import assert from "node:assert/strict";
import { test } from "node:test";

import type { Seniority } from "@/shared/contracts/preferences";
import { applySearchRules, EMPTY_PREFERENCES } from "@/shared/preferences/search-rules";

test("several seniority levels are kept, in the order of the scale", () => {
  const { seniorities } = applySearchRules({ ...EMPTY_PREFERENCES, seniorities: ["mid", "entry"] });
  assert.deepEqual(seniorities, ["entry", "mid"]);
});

test("unknown and repeated seniority levels are dropped", () => {
  const { seniorities } = applySearchRules({
    ...EMPTY_PREFERENCES,
    seniorities: ["senior", "principal" as Seniority, "senior"],
  });
  assert.deepEqual(seniorities, ["senior"]);
});

test("no seniority level means any level", () => {
  assert.deepEqual(EMPTY_PREFERENCES.seniorities, []);
  assert.deepEqual(applySearchRules(EMPTY_PREFERENCES).seniorities, []);
});
