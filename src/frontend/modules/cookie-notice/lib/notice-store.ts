/** Where a browser remembers the cookie notice was dismissed: localStorage, not a cookie. */
export const NOTICE_KEY = "jobak:cookie-notice";

/**
 * Raised when what the notice says changes (a new cookie, say), so that
 * browsers that dismissed the old wording see the new one.
 */
export const NOTICE_VERSION = "1";

type NoticeStorage = Pick<Storage, "getItem" | "setItem">;

/**
 * The notice's dismissed flag. Storage can be missing, blocked or throw
 * (private windows, strict settings), so every access is guarded and a
 * dismissal is also kept in memory: the notice stays hidden for the rest of
 * the visit even when it can't be remembered.
 */
export function createNoticeStore(getStorage: () => NoticeStorage | undefined) {
    const listeners = new Set<() => void>();
    let dismissedThisVisit = false;

    function stored(): string | null {
        try {
            return getStorage()?.getItem(NOTICE_KEY) ?? null;
        } catch {
            return null;
        }
    }

    return {
        isDismissed(): boolean {
            return dismissedThisVisit || stored() === NOTICE_VERSION;
        },
        dismiss(): void {
            dismissedThisVisit = true;
            try {
                getStorage()?.setItem(NOTICE_KEY, NOTICE_VERSION);
            } catch {
                // kept for this visit only
            }
            for (const listener of listeners) listener();
        },
        subscribe(listener: () => void): () => void {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}
