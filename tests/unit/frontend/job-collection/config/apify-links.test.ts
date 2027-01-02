import assert from "node:assert/strict";
import { test } from "node:test";

import { APIFY_SIGNUP_URL, apifyReferralUrl } from "@/frontend/modules/job-collection/config/apify-links";
import { ACTORS } from "@/frontend/modules/job-collection/config/actors";

test("the sign-up link is apify.com with the partner code", () => {
    assert.equal(APIFY_SIGNUP_URL, "https://apify.com/?fpr=smr8by");
});

test("a store page link keeps its path and carries the partner code", () => {
    assert.equal(apifyReferralUrl("curious_coder/linkedin-jobs-scraper"), "https://apify.com/curious_coder/linkedin-jobs-scraper?fpr=smr8by");
});

test("every actor's store link carries the partner code", () => {
    for (const actor of ACTORS) {
        const url = new URL(actor.storeUrl);
        assert.equal(url.origin, "https://apify.com", actor.actorId);
        assert.equal(url.pathname, `/${actor.actorId}`, actor.actorId);
        assert.equal(url.searchParams.get("fpr"), "smr8by", actor.actorId);
    }
});
