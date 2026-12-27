import assert from "node:assert/strict";
import { test } from "node:test";

import { jobakMetadata } from "@/frontend/shared/config/metadata";
import { SITE_URL } from "@/frontend/shared/config/site";

test("the site's address is jobak.net", () => {
    assert.equal(SITE_URL, "https://jobak.net");
});

test("shared links and their images resolve against the site's address", () => {
    assert.equal(String(jobakMetadata.metadataBase), `${SITE_URL}/`);
    assert.equal(jobakMetadata.openGraph?.url, SITE_URL);
});
