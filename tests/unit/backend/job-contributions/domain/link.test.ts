import assert from "node:assert/strict";
import { test } from "node:test";

import { cleanLink } from "@/backend/modules/job-contributions/domain/link";

test("the host is lower-cased and the #part dropped", () => {
    assert.equal(cleanLink("https://Example.COM/jobs/Senior-Dev#apply"), "https://example.com/jobs/Senior-Dev");
});

test("tracking parameters are dropped, whatever their case", () => {
    assert.equal(
        cleanLink("https://www.linkedin.com/jobs/view/123/?refId=a&trackingId=b&trk=c&UTM_Source=d&utm_medium=e"),
        "https://www.linkedin.com/jobs/view/123/",
    );
    assert.equal(cleanLink("https://example.com/job?fbclid=1&gclid=2&msclkid=3"), "https://example.com/job");
});

test("parameters that name the job are kept, in their order", () => {
    assert.equal(
        cleanLink("https://eg.indeed.com/viewjob?jk=abc123&utm_campaign=x&from=serp"),
        "https://eg.indeed.com/viewjob?jk=abc123&from=serp",
    );
});

test("variations of one link come out the same", () => {
    const variants = [
        "https://example.com/job/1",
        "https://EXAMPLE.com/job/1#top",
        "https://example.com/job/1?utm_source=x",
        "https://example.com:443/job/1?trk=y#z",
    ];
    assert.deepEqual(new Set(variants.map(cleanLink)).size, 1);
});

test("a link that doesn't parse is left as it is", () => {
    assert.equal(cleanLink("not a link"), "not a link");
});
