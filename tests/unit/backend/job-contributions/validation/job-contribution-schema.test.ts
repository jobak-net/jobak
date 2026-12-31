import assert from "node:assert/strict";
import { test } from "node:test";

import { jobContributionSchema } from "@/backend/modules/job-contributions/validation/job-contribution-schema";

const job = { title: "Full Stack Developer", company: "Acme", location: "Cairo", url: "https://example.com/1", postedAt: null, salary: null };
const request = (overrides: Record<string, unknown> = {}) => ({
    search: { title: "Full Stack Engineer", country: "EG" },
    site: "wuzzuf",
    jobs: [job],
    ...overrides,
});

test("a well-formed request passes", () => {
    assert.equal(jobContributionSchema.safeParse(request()).success, true);
});

test("more than 100 jobs, or none, are refused", () => {
    assert.equal(jobContributionSchema.safeParse(request({ jobs: Array(101).fill(job) })).success, false);
    assert.equal(jobContributionSchema.safeParse(request({ jobs: [] })).success, false);
});

test("a link that isn't http(s) is refused", () => {
    assert.equal(jobContributionSchema.safeParse(request({ jobs: [{ ...job, url: "javascript:alert(1)" }] })).success, false);
    assert.equal(jobContributionSchema.safeParse(request({ jobs: [{ ...job, url: "/relative" }] })).success, false);
});

test("a site id outside [a-z0-9-] is refused", () => {
    assert.equal(jobContributionSchema.safeParse(request({ site: "Bad Site" })).success, false);
});

test("a country outside the list is refused", () => {
    assert.equal(jobContributionSchema.safeParse(request({ search: { title: "Full Stack Engineer", country: "ZZ" } })).success, false);
});

test("over-long fields are refused", () => {
    assert.equal(jobContributionSchema.safeParse(request({ jobs: [{ ...job, title: "x".repeat(301) }] })).success, false);
    assert.equal(jobContributionSchema.safeParse(request({ jobs: [{ ...job, salary: "x".repeat(201) }] })).success, false);
});

test("a date as the site wrote it is accepted, up to 100 characters", () => {
    assert.equal(jobContributionSchema.safeParse(request({ jobs: [{ ...job, postedAt: "4 days ago" }] })).success, true);
    assert.equal(jobContributionSchema.safeParse(request({ jobs: [{ ...job, postedAt: "x".repeat(101) }] })).success, false);
});
