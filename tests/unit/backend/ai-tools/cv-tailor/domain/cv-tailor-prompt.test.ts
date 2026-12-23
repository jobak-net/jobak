import assert from "node:assert/strict";
import { test } from "node:test";

import { scanJobPosting } from "@/shared/ai-tools";
import type { CvInput } from "@/shared/contracts/cv-review";
import type { FitCategoryId } from "@/shared/contracts/cv-tailor";

import { companyPagesBlock, COMPANY_PAGES_RULE } from "@/backend/modules/ai-tools/shared/domain/company-pages";
import { buildFitPrompt, buildTailorPrompt } from "@/backend/modules/ai-tools/cv-tailor/domain/cv-tailor-prompt";

const cv = { text: "Sam. Frontend engineer. Built dashboards in React.", source: "text" } as CvInput;
const job = { company: "Acme", title: "Engineer" };
const scan = scanJobPosting("We build rockets and need a frontend engineer who knows React well.");
const scores = { technical: 20, experience: 15, responsibilities: 10, qualifications: 10, domain: 3, preferred: 2 } as Record<FitCategoryId, number>;
const pages = [{ url: "https://acme.com/about", title: "About", text: "Acme makes rockets for schools." }];

const builders = {
  buildFitPrompt: (p?: typeof pages) => (p ? buildFitPrompt(cv, job, scan, p) : buildFitPrompt(cv, job, scan)),
  buildTailorPrompt: (p?: typeof pages) =>
    p ? buildTailorPrompt(cv, job, scan, ["x"], scores, p) : buildTailorPrompt(cv, job, scan, ["x"], scores),
};

for (const [name, build] of Object.entries(builders)) {
  test(`${name} adds the company block and rule when pages are given`, () => {
    const { system, user } = build(pages);
    assert.ok(user.includes(companyPagesBlock(pages)));
    assert.ok(user.indexOf("<company_pages>") > user.indexOf("</job_posting>"));
    assert.ok(system.includes(COMPANY_PAGES_RULE));
  });

  test(`${name} is unchanged without pages`, () => {
    const base = build();
    assert.deepEqual(build([]), base);
    assert.ok(!base.user.includes("<company_pages>"));
    assert.ok(!base.system.includes(COMPANY_PAGES_RULE));
  });
}
