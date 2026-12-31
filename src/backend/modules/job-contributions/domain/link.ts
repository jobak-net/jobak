/*
 * Query parameters that only say where a click came from, never which job a
 * link is. Matched without case. Anything not listed is kept, because some
 * sites name the job in the query (Indeed's `jk`).
 */
const TRACKING_PREFIXES = ["utm_"];
const TRACKING_NAMES = new Set([
    "fbclid",
    "gclid",
    "gbraid",
    "wbraid",
    "msclkid",
    "mc_cid",
    "mc_eid",
    "_hsenc",
    "_hsmi",
    "trk",
    "trkinfo",
    "trackingid",
    "refid",
]);

function isTracking(name: string): boolean {
    const lower = name.toLowerCase();
    return TRACKING_NAMES.has(lower) || TRACKING_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

/**
 * A contributed job's link in one spelling: lower-case host, no default port,
 * no `#part`, no tracking parameters. Variations of one link then meet in the
 * pool's unique `apply_url`, so a job can't be sent again, or brought back
 * after it was removed, by dressing its link up differently.
 */
export function cleanLink(link: string): string {
    let url: URL;
    try {
        url = new URL(link);
    } catch {
        return link;
    }
    url.hash = "";
    for (const name of [...url.searchParams.keys()]) {
        if (isTracking(name)) url.searchParams.delete(name);
    }
    return url.href;
}
