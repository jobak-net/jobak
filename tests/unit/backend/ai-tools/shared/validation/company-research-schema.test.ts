import assert from "node:assert/strict";
import { test } from "node:test";

import { companyResearchSchema } from "@/backend/modules/ai-tools/shared/validation/company-research-schema";

const page = (n: number, length = 100) => ({ url: `https://acme.com/${n}`, title: `Page ${n}`, text: "x".repeat(length) });
const body = (pages: ReturnType<typeof page>[]) => ({ website: "https://acme.com/", pages });

test("accepts a valid body", () => {
  assert.equal(companyResearchSchema(3_000).safeParse(body([page(1), page(2)])).success, true);
});

test("accepts empty pages", () => {
  assert.equal(companyResearchSchema(3_000).safeParse(body([])).success, true);
});

test("rejects more than 4 pages", () => {
  assert.equal(companyResearchSchema(10_000).safeParse(body([1, 2, 3, 4, 5].map((n) => page(n)))).success, false);
});

test("rejects a page text over 2,500 characters", () => {
  assert.equal(companyResearchSchema(10_000).safeParse(body([page(1, 2_501)])).success, false);
});

test("rejects page text over the tool's total with a clear message", () => {
  const result = companyResearchSchema(3_000).safeParse(body([page(1, 2_000), page(2, 1_500)]));
  assert.equal(result.success, false);
  assert.equal(result.error?.issues[0]?.message, "Company pages are too long");
});
