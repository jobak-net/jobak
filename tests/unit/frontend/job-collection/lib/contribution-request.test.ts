import assert from "node:assert/strict";
import { test } from "node:test";

import { contributionFor } from "@/frontend/modules/job-collection/lib/contribution-request";
import type { CollectedJob, SearchInput } from "@/frontend/modules/job-collection/types/catalogue";

const search: SearchInput = { title: "Full Stack Engineer", country: "EG", city: "Cairo", jobsPerSite: 25 };
const job = (i: number): CollectedJob => ({
    site: "wuzzuf",
    title: `Developer ${i}`,
    company: "Acme",
    location: "Cairo",
    url: `https://wuzzuf.net/jobs/${i}`,
    postedAt: null,
    salary: null,
});

test("one site's jobs become one request, without the city or the site on each job", () => {
    const request = contributionFor(search, "wuzzuf", [job(1)]);
    assert.deepEqual(request, {
        search: { title: "Full Stack Engineer", country: "EG" },
        site: "wuzzuf",
        jobs: [{ title: "Developer 1", company: "Acme", location: "Cairo", url: "https://wuzzuf.net/jobs/1", postedAt: null, salary: null }],
    });
});

test("at most 100 jobs go in a request", () => {
    const request = contributionFor(search, "wuzzuf", Array.from({ length: 150 }, (_, i) => job(i)));
    assert.equal(request?.jobs.length, 100);
});

test("no jobs, no request", () => {
    assert.equal(contributionFor(search, "wuzzuf", []), null);
});
