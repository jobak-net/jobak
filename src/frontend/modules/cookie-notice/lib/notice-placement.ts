/*
 * Onboarding is full-screen, one question at a time, with the step's buttons
 * (Back, Continue) in a bar pinned to the bottom of the screen, right where the
 * notice sits. It waits for the next page instead of covering them.
 */
const PATHS_WITHOUT_NOTICE = ["/onboarding"];

/** Whether the cookie notice may show on this page. */
export function showsNoticeOn(pathname: string | null): boolean {
    if (!pathname) return true;
    return !PATHS_WITHOUT_NOTICE.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/*
 * The dashboard's sidebar is fixed on the left, above everything (z-50), at
 * 260px or 72px collapsed: on the left the notice slid under it. On the right
 * it stays clear whatever the sidebar's width.
 */
const DASHBOARD = "/dashboard";

/** Which bottom corner the notice sits in on this page (from the `sm` breakpoint; below it, it spans the width). */
export function noticeSide(pathname: string | null): "left" | "right" {
    if (!pathname) return "left";
    return pathname === DASHBOARD || pathname.startsWith(`${DASHBOARD}/`) ? "right" : "left";
}
