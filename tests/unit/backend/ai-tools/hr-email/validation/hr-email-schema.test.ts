import assert from "node:assert/strict";
import { test } from "node:test";

import type { HrEmailRequest } from "@/shared/contracts/hr-email";

import { hrEmailSchema } from "@/backend/modules/ai-tools/hr-email/validation/hr-email-schema";

const base: HrEmailRequest = {
  provider: "openai",
  purpose: "apply",
  tone: "friendly",
  sender: { name: "Sam" },
  recipient: { name: "", email: "" },
  job: { company: "Acme", title: "Engineer", posting: "We need a frontend engineer." },
  context: { theirMessage: "", draft: "", notes: "" },
};
const company = { website: "https://acme.com", pages: [{ url: "https://acme.com/about", title: "About", text: "Acme makes rockets." }] };

test("accepts company on apply", () => {
  assert.equal(hrEmailSchema.safeParse({ ...base, company }).success, true);
});

test("accepts a request without company on any purpose", () => {
  assert.equal(hrEmailSchema.safeParse({ ...base, purpose: "thank-you" }).success, true);
});

test("rejects company on thank-you", () => {
  const result = hrEmailSchema.safeParse({ ...base, purpose: "thank-you", company });
  assert.equal(result.success, false);
  const issue = result.error?.issues.find((i) => i.path[0] === "company");
  assert.deepEqual(issue?.path, ["company"]);
  assert.equal(issue?.message, "Company research isn't used for this email");
});
