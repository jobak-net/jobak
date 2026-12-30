/**
 * Where the user's Steel API key lives: this browser's `localStorage`, under a
 * key per Jobak account, so two accounts on one browser never share a key. It
 * is never sent to Jobak's server.
 *
 * Storage can be missing or throw (a private window, blocked site data), so
 * every access is guarded: a failure reads as `blocked`, never as a crash.
 */

export type SteelKeyRead = { state: "saved"; key: string } | { state: "none" } | { state: "blocked" };

export function steelKeyName(accountId: string): string {
    return `jobak.steel-key.${accountId}`;
}

/** The browser's `localStorage`, or undefined where there is none or touching it throws. */
function browserStorage(): Storage | undefined {
    try {
        return typeof window === "undefined" ? undefined : window.localStorage;
    } catch {
        return undefined;
    }
}

export function readSteelKey(accountId: string, storage: Storage | undefined = browserStorage()): SteelKeyRead {
    if (!storage) return { state: "blocked" };
    try {
        const key = storage.getItem(steelKeyName(accountId))?.trim();
        return key ? { state: "saved", key } : { state: "none" };
    } catch {
        return { state: "blocked" };
    }
}

/** Fired on this tab when the Steel key is saved or removed; other tabs hear the browser's own `storage` event. */
export const STEEL_KEY_CHANGED = "jobak:steel-key";

/** Where the change is announced: the window, or nothing on the server. */
type ChangeTarget = Pick<EventTarget, "dispatchEvent">;

function announceChange(target: ChangeTarget | undefined): void {
    target?.dispatchEvent(new Event(STEEL_KEY_CHANGED));
}

const browserWindow = (): ChangeTarget | undefined => (typeof window === "undefined" ? undefined : window);

/** False when the key is blank or the browser won't keep it. Announces the change on success. */
export function saveSteelKey(
    accountId: string,
    key: string,
    storage: Storage | undefined = browserStorage(),
    announceTo: ChangeTarget | undefined = browserWindow(),
): boolean {
    const trimmed = key.trim();
    if (!storage || !trimmed) return false;
    try {
        storage.setItem(steelKeyName(accountId), trimmed);
    } catch {
        return false;
    }
    announceChange(announceTo);
    return true;
}

export function removeSteelKey(
    accountId: string,
    storage: Storage | undefined = browserStorage(),
    announceTo: ChangeTarget | undefined = browserWindow(),
): void {
    try {
        storage?.removeItem(steelKeyName(accountId));
    } catch {
        /* nothing kept, nothing to remove */
    }
    announceChange(announceTo);
}
