import { APPLICATION_STAGES, type Application, type ApplicationStage } from "@/shared/contracts/applications";

/*
 * The board's state changes, pure so they can be tested and rolled back. A
 * move shows at once; if the server refuses it, `restoreCard` puts the card
 * back exactly as it was, whatever else moved in the meantime.
 */

/** The card at `stage`, first in the list (most recently moved), as the server will store it. */
export function moveCard(cards: Application[], jobId: string, stage: ApplicationStage, now: string): Application[] {
    const card = cards.find((c) => c.jobId === jobId);
    if (!card) return cards;
    const moved: Application = {
        ...card,
        stage,
        stageChangedAt: now,
        appliedAt: card.appliedAt ?? (stage === "saved" ? null : now),
    };
    return [moved, ...cards.filter((c) => c.jobId !== jobId)];
}

export function removeCard(cards: Application[], jobId: string): Application[] {
    return cards.filter((c) => c.jobId !== jobId);
}

/** The server's version of a card, in its place. */
export function replaceCard(cards: Application[], card: Application): Application[] {
    return cards.map((c) => (c.jobId === card.jobId ? card : c));
}

/** A card as it was before a failed move or removal: in its place if still listed, else back on the board. */
export function restoreCard(cards: Application[], previous: Application): Application[] {
    return cards.some((c) => c.jobId === previous.jobId) ? replaceCard(cards, previous) : [previous, ...cards];
}

export function countByStage(cards: Application[]): Record<ApplicationStage, number> {
    const counts = Object.fromEntries(APPLICATION_STAGES.map((stage) => [stage, 0])) as Record<ApplicationStage, number>;
    for (const card of cards) counts[card.stage] += 1;
    return counts;
}

const DAY = 24 * 60 * 60 * 1000;

/** When a card last moved, in calendar days ("Today", "4d ago", "2 Nov"); null if it never moved. */
export function movedLabel(iso: string | null, now: Date): string | null {
    if (!iso) return null;
    const date = new Date(iso);
    const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((startOf(now) - startOf(date)) / DAY);
    if (days <= 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
