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
