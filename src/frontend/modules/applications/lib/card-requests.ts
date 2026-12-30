import type { Application } from "@/shared/contracts/applications";

/** What became of one request, for the board to act on. */
export type CardOutcome =
    /** A newer request for the card has started since: this answer is not shown. */
    | { kind: "stale" }
    /** Stored: the card as the server has it, or null once removed. */
    | { kind: "ok"; card: Application | null }
    /** Refused: show the error and put the card back as the server last had it (undefined: not on the board). */
    | { kind: "failed"; restore: Application | undefined; error: unknown };

/**
 * Sends each card's moves to the server one after another, and remembers the
 * card as the server last confirmed it.
 *
 * In order, because two moves sent at once may be written in either order:
 * the screen would end on the second stage and the database on the first. A
 * failure rolls back to the confirmed card, not to whatever was on screen,
 * which may itself be a move that never got saved.
 */
export function createCardRequests(initial: Application[]) {
    const confirmed = new Map(initial.map((card) => [card.jobId, card]));
    const queue = new Map<string, Promise<unknown>>();
    const latest = new Map<string, number>();

    async function run(jobId: string, id: number, request: () => Promise<Application | null>): Promise<CardOutcome> {
        try {
            const card = await request();
            if (card) confirmed.set(jobId, card);
            else confirmed.delete(jobId);
            return latest.get(jobId) === id ? { kind: "ok", card } : { kind: "stale" };
        } catch (error) {
            return latest.get(jobId) === id ? { kind: "failed", restore: confirmed.get(jobId), error } : { kind: "stale" };
        }
    }

    return {
        /** Runs `request` once the card's earlier requests have settled. It resolves with the stored card, or null for a removal. */
        send(jobId: string, request: () => Promise<Application | null>): Promise<CardOutcome> {
            const id = (latest.get(jobId) ?? 0) + 1;
            latest.set(jobId, id);
            const outcome = (queue.get(jobId) ?? Promise.resolve()).then(() => run(jobId, id, request));
            queue.set(jobId, outcome);
            return outcome;
        },
    };
}
