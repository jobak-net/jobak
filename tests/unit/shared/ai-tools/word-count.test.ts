import assert from "node:assert/strict";
import { test } from "node:test";

import { countWords } from "@/shared/ai-tools";

test("counts words separated by spaces", () => {
    assert.equal(countWords("Built a React app"), 4);
    assert.equal(countWords("  "), 0);
});

test("punctuation alone isn't a word", () => {
    assert.equal(countWords("— 3 years —"), 2);
    assert.equal(countWords("React/Next.js, TypeScript"), 2);
});

test("counts words in any script", () => {
    assert.equal(countWords("أعمل مطور واجهات منذ ثلاث سنوات"), 6);
});
