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

/** False when the browser won't keep it. */
export function saveSteelKey(accountId: string, key: string, storage: Storage | undefined = browserStorage()): boolean {
    if (!storage) return false;
    try {
        storage.setItem(steelKeyName(accountId), key.trim());
        return true;
    } catch {
        return false;
    }
}

export function removeSteelKey(accountId: string, storage: Storage | undefined = browserStorage()): void {
    try {
        storage?.removeItem(steelKeyName(accountId));
    } catch {
        /* nothing kept, nothing to remove */
    }
}
