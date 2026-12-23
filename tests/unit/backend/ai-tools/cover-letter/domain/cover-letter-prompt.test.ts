import assert from "node:assert/strict";
import { test } from "node:test";

import { scanJobPosting } from "@/shared/ai-tools";

import { companyPagesBlock, COMPANY_PAGES_RULE } from "@/backend/modules/ai-tools/shared/domain/company-pages";
import { buildCoverLetterPrompt, type CoverLetterBrief } from "@/backend/modules/ai-tools/cover-letter/domain/cover-letter-prompt";

const brief: CoverLetterBrief = {
  profile: { fullName: "Sam", skills: ["React"], targetTitles: [], seniority: null, field: null, locations: [], workModes: [] },
  applicant: { name: "Sam", role: "Engineer" },
  job: { company: "Acme", title: "Engineer" },
  scan: scanJobPosting("We build rockets and need a frontend engineer who knows React well."),
  tone: "warm",
  matchedSkills: ["React"],
};
const pages = [{ url: "https://acme.com/about", title: "About", text: "Acme makes rockets for schools." }];

test("adds the company block and rule when pages are given", () => {
  const { system, user } = buildCoverLetterPrompt(brief, pages);
  assert.ok(user.includes(companyPagesBlock(pages)));
  assert.ok(user.indexOf("<company_pages>") > user.indexOf("</job_posting>"));
  assert.ok(system.includes(COMPANY_PAGES_RULE));
});

test("is unchanged without pages", () => {
  const base = buildCoverLetterPrompt(brief);
  assert.deepEqual(buildCoverLetterPrompt(brief, []), base);
  assert.ok(!base.user.includes("<company_pages>"));
  assert.ok(!base.system.includes(COMPANY_PAGES_RULE));
});
