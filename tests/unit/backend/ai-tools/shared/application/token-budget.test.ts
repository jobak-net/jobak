import assert from "node:assert/strict";
import { test } from "node:test";

import { inputCharsLeft } from "@/backend/modules/ai-tools/shared/application/token-budget";

test("inputCharsLeft is the budget left after the reply minimum and the prompt", () => {
  const prompt = { system: "s".repeat(1_500), user: "u".repeat(2_000) };
  assert.equal(inputCharsLeft(prompt, 1_000), (7_400 - 1_000) * 3.5 - 3_500);
});

test("inputCharsLeft is never negative", () => {
  assert.equal(inputCharsLeft({ system: "s".repeat(30_000), user: "" }, 1_000), 0);
});
