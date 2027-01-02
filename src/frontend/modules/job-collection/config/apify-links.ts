/**
 * Links to apify.com carry Jobak's Apify partner code (`fpr`, read by
 * Apify's affiliate program), so an account someone makes after following
 * one is credited to Jobak. Only links to apify.com itself: the console
 * (console.apify.com) is for people who already have an account, and the
 * API (api.apify.com) is never a link.
 */
const APIFY_PARTNER_CODE = "smr8by";

/** `path` on apify.com (e.g. an actor's `user/name`), with the partner code. */
export function apifyReferralUrl(path = ""): string {
    const url = new URL(path, "https://apify.com/");
    url.searchParams.set("fpr", APIFY_PARTNER_CODE);
    return url.toString();
}

/** Where someone without an Apify account makes one. */
export const APIFY_SIGNUP_URL = apifyReferralUrl();
