import assert from "node:assert/strict";
import { test } from "node:test";

import { keepable, postedDate, workplaceOf } from "@/backend/modules/job-contributions/domain/contribution-rules";
import type { ContributedJob } from "@/shared/contracts/job-contributions";

const now = new Date("2026-12-31T12:00:00Z");
const job = (overrides: Partial<ContributedJob> = {}): ContributedJob => ({
    title: "Full Stack Developer",
    company: "Acme",
    location: "Cairo, Egypt",
    url: "https://example.com/jobs/1",
    postedAt: "2026-12-20T00:00:00Z",
    salary: null,
    ...overrides,
});

test("a recent, on-topic job with a company is kept", () => {
    assert.equal(keepable(job(), "Full Stack Engineer", now), true);
});

test("a job with no company is dropped", () => {
    assert.equal(keepable(job({ company: null }), "Full Stack Engineer", now), false);
    assert.equal(keepable(job({ company: "  " }), "Full Stack Engineer", now), false);
});

test("a job posted more than 30 days ago is dropped", () => {
    assert.equal(keepable(job({ postedAt: "2026-11-30T11:00:00Z" }), "Full Stack Engineer", now), false);
    assert.equal(keepable(job({ postedAt: "2026-12-02T00:00:00Z" }), "Full Stack Engineer", now), true);
});

test("an undated job is kept", () => {
    assert.equal(keepable(job({ postedAt: null }), "Full Stack Engineer", now), true);
});

test("an off-topic job is dropped", () => {
    assert.equal(keepable(job({ title: "Data Scientist" }), "Full Stack Engineer", now), false);
});

test("remote when the title or location says so, else unknown", () => {
    assert.equal(workplaceOf(job({ location: "Remote" }), "linkedin"), "remote");
    assert.equal(workplaceOf(job({ title: "Full Stack Developer (Remote)" }), "linkedin"), "remote");
    assert.equal(workplaceOf(job(), "linkedin"), null);
});

test("a job listed as worldwide or anywhere is remote", () => {
    assert.equal(workplaceOf(job({ location: "Worldwide" }), "yc-startups"), "remote");
    assert.equal(workplaceOf(job({ location: "Anywhere" }), "yc-startups"), "remote");
});

test("every job on a remote-only board is remote", () => {
    for (const site of ["himalayas", "remote-ok", "we-work-remotely"]) {
        assert.equal(workplaceOf(job({ location: "Germany" }), site), "remote", site);
    }
});

test("a Wellfound job without a place came from its remote search", () => {
    assert.equal(workplaceOf(job({ location: null }), "wellfound"), "remote");
    assert.equal(workplaceOf(job({ location: "  " }), "wellfound"), "remote");
    assert.equal(workplaceOf(job({ location: "San Francisco" }), "wellfound"), null);
    assert.equal(workplaceOf(job({ location: null }), "yc-startups"), null);
});

test("a posting date is read from ISO or from relative text", () => {
    assert.equal(postedDate("2026-12-20T00:00:00Z", now)?.toISOString(), "2026-12-20T00:00:00.000Z");
    assert.equal(postedDate("4 days ago", now)?.toISOString(), "2026-12-27T12:00:00.000Z");
    assert.equal(postedDate("2 weeks ago", now)?.toISOString(), "2026-12-17T12:00:00.000Z");
    assert.equal(postedDate("30+ days ago", now)?.toISOString(), "2026-12-01T12:00:00.000Z");
    assert.equal(postedDate("Just posted", now), null);
    assert.equal(postedDate(null, now), null);
});

test("a job the site says is over a month old is dropped", () => {
    assert.equal(keepable(job({ postedAt: "2 months ago" }), "Full Stack Engineer", now), false);
});

test("a posting date in the future is treated as undated", () => {
    assert.equal(postedDate("2027-06-01T00:00:00Z", now), null);
    assert.equal(postedDate("2031-01-01", now), null);
    // A few hours ahead is clock skew between time zones, not a lie.
    assert.equal(postedDate("2026-12-31T20:00:00Z", now)?.toISOString(), "2026-12-31T20:00:00.000Z");
});

test("a job claiming a future date is kept, as undated", () => {
    assert.equal(keepable(job({ postedAt: "2030-01-01T00:00:00Z" }), "Full Stack Engineer", now), true);
});
