import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { readProgress } from "@/frontend/modules/onboarding/questions/orchestrator/saved-progress";

const store = new Map<string, string>();
(globalThis as { window?: unknown }).window = {
  localStorage: { getItem: (key: string) => store.get(key) ?? null },
};
afterEach(() => store.clear());

function saved(draft: Record<string, unknown>): void {
  store.set("k", JSON.stringify({ v: 1, stepId: "details", draft }));
}

test("saved progress keeps several seniority levels", () => {
  saved({ seniorities: ["mid", "entry"] });
  assert.deepEqual(readProgress("k")?.draft.seniorities, ["entry", "mid"]);
});

test("progress saved before levels became a list keeps its one level", () => {
  saved({ seniority: "mid" });
  assert.deepEqual(readProgress("k")?.draft.seniorities, ["mid"]);
});
