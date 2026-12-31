import { DASHBOARD_HREF, SIGN_IN_HREF, SIGN_UP_HREF } from "@/shared/routes";

/** True for `base` itself and anything below it (`/login`, `/login/factor-one`). */
function isUnder(pathname: string, base: string): boolean {
    return pathname === base || pathname.startsWith(`${base}/`);
}

/**
 * Where a visitor who is signed in but still on /login or /register belongs:
 * the page Clerk was asked to return them to (`redirect_url`), when it is on
 * this site and isn't sign-in or sign-up itself, or else the dashboard (which
 * sends an unfinished account on to onboarding).
 *
 * The answer is always a path on this site, never another origin.
 */
export function afterAuthDestination(search: string, origin: string): string {
    const requested = new URLSearchParams(search).get("redirect_url");
    if (!requested) return DASHBOARD_HREF;

    let url: URL;
    try {
        url = new URL(requested, origin);
    } catch {
        return DASHBOARD_HREF;
    }
    if (url.origin !== origin) return DASHBOARD_HREF;
    if (isUnder(url.pathname, SIGN_IN_HREF) || isUnder(url.pathname, SIGN_UP_HREF)) return DASHBOARD_HREF;

    // `https://jobak.net//evil.example` has the path `//evil.example`, which a
    // browser reads as another site. Check the path the way it will be read.
    const path = `${url.pathname}${url.search}${url.hash}`;
    if (!path.startsWith("/") || path.startsWith("//")) return DASHBOARD_HREF;
    try {
        if (new URL(path, origin).origin !== origin) return DASHBOARD_HREF;
    } catch {
        return DASHBOARD_HREF;
    }
    return path;
}
