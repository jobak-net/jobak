import assert from "node:assert/strict";
import { test } from "node:test";

import { isRightToLeft } from "@/frontend/modules/ai-tools/shared/lib/export-cv";

test("Arabic, Hebrew and their presentation forms read right to left", () => {
  for (const text of ["مهندس برمجيات", "מהנדס תוכנה", "\uFB1D", "\uFEFB"]) assert.equal(isRightToLeft(text), true, text);
});

test("Latin, Chinese, Japanese, Korean and Devanagari text don't", () => {
  for (const text of ["Software engineer", "软件工程师", "ソフトウェアエンジニア", "소프트웨어 엔지니어", "सॉफ्टवेयर इंजीनियर"]) {
    assert.equal(isRightToLeft(text), false, text);
  }
});
