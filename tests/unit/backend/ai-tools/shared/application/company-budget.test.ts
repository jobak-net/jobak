import assert from "node:assert/strict";
import { test } from "node:test";

import type { PostingScan } from "@/shared/ai-tools";

import { COMPANY_PAGES_RULE, companyPagesBlock, type ScannedCompany } from "@/backend/modules/ai-tools/shared/domain/company-pages";
import { fitCompanyToPrompt, withCompanyPlantedWords } from "@/backend/modules/ai-tools/shared/application/company-budget";
import { inputCharsLeft, replyCeiling } from "@/backend/modules/ai-tools/shared/application/token-budget";

const scan = (plantedWords: string[]): PostingScan => ({ findings: [], cleaned: "posting", plantedWords });
const company = (pages: ScannedCompany["pages"], plantedWords: string[] = []): ScannedCompany => ({ pages, findings: [], plantedWords });
const page = (n: number, length: number) => ({ url: `https://acme.test/${n}`, title: `Page ${n}`, text: "x".repeat(length) });

test("withCompanyPlantedWords merges the company's words and drops duplicates", () => {
  const merged = withCompanyPlantedWords(scan(["alpha", "beta"]), company([], ["beta", "gamma"]));
  assert.deepEqual(merged.plantedWords, ["alpha", "beta", "gamma"]);
  assert.equal(merged.cleaned, "posting");
});

test("fitCompanyToPrompt with no pages is empty and untrimmed", () => {
  assert.deepEqual(fitCompanyToPrompt(company([]), { system: "s", user: "u" }, 1_500, 5_000), { pages: [], trimmed: false });
});

test("fitCompanyToPrompt keeps everything when there is room", () => {
  const result = fitCompanyToPrompt(company([page(1, 500), page(2, 500)]), { system: "s", user: "u" }, 1_500, 5_000);
  assert.equal(result.pages.length, 2);
  assert.equal(result.trimmed, false);
});

test("fitCompanyToPrompt counts the rule and the page tags, so the finished prompt stays in budget", () => {
  const bare = { system: "s".repeat(100), user: "u".repeat(100) };
  const replyMin = 1_500;
  // Leave room for only ~1,000 characters of company text.
  const filler = (7_400 - replyMin) * 3.5 - 200 - 1_000 - 600;
  const tight = { system: bare.system + "s".repeat(Math.floor(filler)), user: bare.user };
  const result = fitCompanyToPrompt(company([page(1, 900), page(2, 900), page(3, 900)]), tight, replyMin, 5_000);
  assert.ok(result.pages.length > 0);
  const system = `${tight.system}\n${COMPANY_PAGES_RULE}`;
  const user = `${tight.user}\n${companyPagesBlock(result.pages)}\n`;
  assert.ok(system.length + user.length <= (7_400 - replyMin) * 3.5, "rebuilt prompt exceeds the input budget");
  assert.ok(system.length + user.length - tight.system.length - tight.user.length <= inputCharsLeft(tight, replyMin));
});

test("fitCompanyToPrompt is trimmed when a page is dropped or cut", () => {
  const result = fitCompanyToPrompt(company([page(1, 2_000), page(2, 2_000), page(3, 2_000)]), { system: "s", user: "u" }, 1_500, 2_500);
  assert.equal(result.trimmed, true);
  assert.ok(result.pages.length < 3 || result.pages.some((p) => p.text.length < 2_000));
});

test("fitCompanyToPrompt gives no pages when the prompt leaves no room", () => {
  const full = { system: "s".repeat(30_000), user: "" };
  assert.deepEqual(fitCompanyToPrompt(company([page(1, 500)]), full, 1_500, 5_000), { pages: [], trimmed: true });
});

test("company text takes only the slack: the reply ceiling with pages equals the one without them", () => {
  const limits = { max: 3_000, min: 1_500 };
  // Roughly a cover letter with an 8,000-character posting.
  const bare = { system: "s".repeat(4_000), user: "u".repeat(8_000) };
  const fitted = fitCompanyToPrompt(company([page(1, 2_500), page(2, 2_500), page(3, 2_500)]), bare, replyCeiling(bare, limits), 6_000);
  assert.ok(fitted.pages.length > 0, "some company text should fit in the slack");
  const final = { system: `${bare.system}\n${COMPANY_PAGES_RULE}`, user: `${bare.user}\n${companyPagesBlock(fitted.pages)}\n` };
  assert.ok(Math.abs(replyCeiling(final, limits) - replyCeiling(bare, limits)) <= 1, `${replyCeiling(final, limits)} vs ${replyCeiling(bare, limits)}`);
  // Counting against the smallest reply instead is what ate the ceiling.
  const greedy = fitCompanyToPrompt(company([page(1, 2_500), page(2, 2_500), page(3, 2_500)]), bare, limits.min, 6_000);
  const greedyFinal = { system: final.system, user: `${bare.user}\n${companyPagesBlock(greedy.pages)}\n` };
  assert.ok(replyCeiling(greedyFinal, limits) < replyCeiling(bare, limits));
});
