import assert from "node:assert/strict";
import { test } from "node:test";

import { jobakMetadata } from "@/frontend/shared/config/metadata";
import { SITE_URL } from "@/frontend/shared/config/site";

test("the site's address is jobak.net", () => {
    assert.equal(SITE_URL, "https://jobak.net");
});

test("shared links name no X/Twitter account, since Jobak has none", () => {
    assert.ok(jobakMetadata.twitter && !("creator" in jobakMetadata.twitter));
});

test("shared links and their images resolve against the site's address", () => {
    assert.equal(String(jobakMetadata.metadataBase), `${SITE_URL}/`);
    assert.equal(jobakMetadata.openGraph?.url, SITE_URL);
});
