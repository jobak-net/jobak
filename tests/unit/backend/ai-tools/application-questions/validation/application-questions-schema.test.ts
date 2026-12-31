import assert from "node:assert/strict";
import { test } from "node:test";

import type { ApplicationQuestionsRequest } from "@/shared/contracts/application-questions";

import { applicationQuestionsSchema } from "@/backend/modules/ai-tools/application-questions/validation/application-questions-schema";

const POSTING = "We are hiring a frontend engineer to build our React dashboard for logistics teams in Cairo.";
const CV = `Sam Doe. Frontend developer. ${"Built React dashboards for logistics teams at Rawaj. ".repeat(5)}`;
const base: ApplicationQuestionsRequest = {
    provider: "groq",
    job: { company: "Acme", title: "Frontend Engineer", posting: POSTING },
    cv: { text: CV, source: "text" },
    questions: [{ text: "Why do you want to join us?" }],
};
const parse = (body: unknown) => applicationQuestionsSchema.safeParse(body);

test("accepts a form with one question and no word limit", () => {
    assert.equal(parse(base).success, true);
});

test("company and title may be empty", () => {
    assert.equal(parse({ ...base, job: { ...base.job, company: "", title: "" } }).success, true);
});

test("refuses no questions, and more than 15", () => {
    assert.equal(parse({ ...base, questions: [] }).success, false);
    const sixteen = Array.from({ length: 16 }, (_, i) => ({ text: `Question number ${i + 1}?` }));
    assert.equal(parse({ ...base, questions: sixteen }).success, false);
    assert.equal(parse({ ...base, questions: sixteen.slice(0, 15) }).success, true);
});

test("refuses a question under 3 characters", () => {
    assert.equal(parse({ ...base, questions: [{ text: "Hi" }] }).success, false);
});

test("refuses a word limit under 10 or over 500", () => {
    assert.equal(parse({ ...base, questions: [{ text: "Why us?", wordLimit: 9 }] }).success, false);
    assert.equal(parse({ ...base, questions: [{ text: "Why us?", wordLimit: 501 }] }).success, false);
    assert.equal(parse({ ...base, questions: [{ text: "Why us?", wordLimit: 10 }] }).success, true);
    assert.equal(parse({ ...base, questions: [{ text: "Why us?", wordLimit: 12.5 }] }).success, false);
});

test("refuses a posting under 80 characters", () => {
    assert.equal(parse({ ...base, job: { ...base.job, posting: "Frontend engineer, React." } }).success, false);
});
