import type { MetadataRoute } from "next";

import { SITE_URL } from "./site";

/**
 * What search engines may crawl (`/robots.txt`) and the pages we point them at
 * (`/sitemap.xml`). `src/app/robots.ts` and `src/app/sitemap.ts` pass
 * `isProductionSite`; taking it as an argument keeps both modes testable.
 */

/**
 * The public pages worth finding, in the order the site presents them.
 *
 * Not listed: `/talent` (`index: false` until it has profiles), single jobs
 * (they expire, and crawlers reach them from `/jobs`), and everything behind
 * sign-in. A new public page goes here unless its metadata keeps it out of the
 * index.
 */
const INDEXED_PATHS = [
    "/",
    "/features",
    "/how-it-works",
    "/jobs",
    "/about",
    "/faq",
    "/support",
    "/feedback",
    "/privacy",
    "/terms",
] as const;

/**
 * The `robots` meta tag only helps once a crawler renders a page. Outside
 * production (the development pipeline, previews) this blocks crawling outright.
 */
export function robotsFor(production: boolean): MetadataRoute.Robots {
    if (!production) return { rules: { userAgent: "*", disallow: "/" } };

    return {
        rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/"] },
        sitemap: `${SITE_URL}/sitemap.xml`,
    };
}

/**
 * No `lastModified`, `changeFrequency` or `priority`: Google ignores the last
 * two, and a date we can't keep accurate is worse than none. Outside production
 * the list is empty, matching the robots rules.
 */
export function sitemapFor(production: boolean): MetadataRoute.Sitemap {
    if (!production) return [];
    return INDEXED_PATHS.map((path) => ({ url: path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}` }));
}
