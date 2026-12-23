import assert from "node:assert/strict";
import { test } from "node:test";

import { fitCompanyPages } from "@/shared/ai-tools/fit-company-pages";

const page = (n: number, size: number) => ({ url: `https://a.com/${n}`, title: `P${n}`, text: "x".repeat(size) });

test("fitCompanyPages trims later pages first", () => {
  const pages = [page(1, 2_000), page(2, 2_000), page(3, 2_000)];
  const fit = fitCompanyPages(pages, 4_500);
  assert.deepEqual(fit.pages.map((p) => p.text.length), [2_000, 2_000, 500]);
  assert.equal(fit.trimmed, true);
});

test("fitCompanyPages drops a page when under 200 characters remain, and every page after it", () => {
  const fit = fitCompanyPages([page(1, 2_000), page(2, 2_000), page(3, 2_000), page(4, 100)], 4_100);
  assert.deepEqual(fit.pages.map((p) => p.text.length), [2_000, 2_000]);
  assert.equal(fit.trimmed, true);
});

test("fitCompanyPages leaves pages untouched when they fit", () => {
  const pages = [page(1, 1_000), page(2, 1_000)];
  const fit = fitCompanyPages(pages, 2_000);
  assert.deepEqual(fit.pages, pages);
  assert.equal(fit.trimmed, false);
});

test("fitCompanyPages returns nothing for no room", () => {
  const fit = fitCompanyPages([page(1, 500)], 0);
  assert.deepEqual(fit.pages, []);
  assert.equal(fit.trimmed, true);
});
