import assert from "node:assert/strict";
import { test } from "node:test";

import { robotsFor, sitemapFor } from "@/frontend/shared/config/crawling";
import { SITE_URL } from "@/frontend/shared/config/site";

test("production robots allow crawling and name the sitemap", () => {
    const robots = robotsFor(true);
    assert.deepEqual(robots.rules, { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/"] });
    assert.equal(robots.sitemap, `${SITE_URL}/sitemap.xml`);
});

test("any other deployment blocks crawling and names no sitemap", () => {
    const robots = robotsFor(false);
    assert.deepEqual(robots.rules, { userAgent: "*", disallow: "/" });
    assert.equal(robots.sitemap, undefined);
});

test("the production sitemap lists the public pages, on the site's address", () => {
    const urls = sitemapFor(true).map((entry) => entry.url);
    assert.deepEqual(urls, [
        `${SITE_URL}/`,
        `${SITE_URL}/features`,
        `${SITE_URL}/how-it-works`,
        `${SITE_URL}/jobs`,
        `${SITE_URL}/about`,
        `${SITE_URL}/faq`,
        `${SITE_URL}/support`,
        `${SITE_URL}/feedback`,
        `${SITE_URL}/privacy`,
        `${SITE_URL}/terms`,
    ]);
});

test("the sitemap leaves out pages kept out of the index", () => {
    const urls = sitemapFor(true).map((entry) => entry.url);
    for (const hidden of ["/talent", "/login", "/register", "/dashboard", "/onboarding"]) {
        assert.ok(!urls.some((url) => url.startsWith(`${SITE_URL}${hidden}`)), `${hidden} is listed`);
    }
});

test("any other deployment has an empty sitemap", () => {
    assert.deepEqual(sitemapFor(false), []);
});
