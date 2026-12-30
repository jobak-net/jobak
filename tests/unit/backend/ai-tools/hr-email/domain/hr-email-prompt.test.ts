import assert from "node:assert/strict";
import { test } from "node:test";

import { scanJobPosting } from "@/shared/ai-tools";
import type { HrEmailRequest } from "@/shared/contracts/hr-email";

import { COMPANY_PAGES_RULE, companyPagesBlock } from "@/backend/modules/ai-tools/shared/domain/company-pages";
import { buildHrEmailPrompt } from "@/backend/modules/ai-tools/hr-email/domain/hr-email-prompt";

const request: HrEmailRequest = {
  provider: "openai",
  purpose: "apply",
  tone: "friendly",
  sender: { name: "Sam" },
  recipient: { name: "", email: "" },
  job: { company: "Acme", title: "Engineer", posting: "We build rockets and need a frontend engineer." },
  context: { theirMessage: "", draft: "", notes: "" },
};
const profile = { fullName: "Sam", skills: ["React"], targetTitles: [], seniorities: [] as ("entry" | "mid" | "senior" | "lead")[], field: null, locations: [], workModes: [] };
const scans = { posting: scanJobPosting(request.job.posting), theirMessage: scanJobPosting("") };
const pages = [{ url: "https://acme.com/about", title: "About", text: "Acme makes rockets for schools." }];

test("adds the company block for apply", () => {
  const { system, user } = buildHrEmailPrompt(request, profile, scans, pages);
  assert.ok(user.includes(companyPagesBlock(pages)));
  assert.ok(user.indexOf("<company_pages>") > user.indexOf("</job_posting>"));
  assert.ok(system.includes(COMPANY_PAGES_RULE));
});

test("is unchanged without pages", () => {
  const base = buildHrEmailPrompt(request, profile, scans);
  assert.deepEqual(buildHrEmailPrompt(request, profile, scans, []), base);
  assert.ok(!base.user.includes("<company_pages>"));
  assert.ok(!base.system.includes(COMPANY_PAGES_RULE));
});

test("names every level the applicant aims for", () => {
  const { user } = buildHrEmailPrompt(request, { ...profile, seniorities: ["entry", "mid"] }, scans);
  assert.ok(user.includes("Level: entry or mid"), user);
});

test("says nothing about level when none is set", () => {
  assert.ok(!buildHrEmailPrompt(request, profile, scans).user.includes("Level:"));
});
