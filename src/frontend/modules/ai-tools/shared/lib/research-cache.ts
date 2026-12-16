/**
 * The session cache for research results, so a second tool for the same job
 * does not scrape again. `sessionStorage` can be missing or throw, so every
 * access is guarded: a failure reads as a miss and a write is dropped.
 * Only the result is stored, never the Steel key. A result with a failure a
 * second try could fix (Steel busy, no network) is not stored, so "try again
 * shortly" really runs again.
 */

import type { ResearchResult } from "./run-research";

function sessionStore(): Storage | undefined {
    try {
        return typeof window === "undefined" ? undefined : window.sessionStorage;
    } catch {
        return undefined;
    }
}

export function readCachedResearch(name: string, storage: Storage | undefined = sessionStore()): ResearchResult | null {
    try {
        const raw = storage?.getItem(name);
        return raw ? (JSON.parse(raw) as ResearchResult) : null;
    } catch {
        return null;
    }
}

export function writeCachedResearch(name: string, result: ResearchResult, storage: Storage | undefined = sessionStore()): void {
    if (result.failed.some((failure) => failure.retryable)) return;
    try {
        storage?.setItem(name, JSON.stringify(result));
    } catch {
        /* nothing kept; the next run scrapes again */
    }
}
