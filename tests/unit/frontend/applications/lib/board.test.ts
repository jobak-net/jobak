import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { countByStage, movedLabel, moveCard, removeCard, replaceCard, restoreCard } from "@/frontend/modules/applications/lib/board";
import type { Application } from "@/shared/contracts/applications";

function card(jobId: string, overrides: Partial<Application> = {}): Application {
    return {
        jobId,
        title: `Job ${jobId}`,
        company: "Acme",
        location: "",
        link: "https://example.com",
        stage: "saved",
        stageChangedAt: null,
        appliedAt: null,
        ...overrides,
    };
}

const NOW = "2026-12-30T12:00:00.000Z";

describe("moveCard", () => {
    test("moves one card to the stage, first in the list, and leaves the others", () => {
        const cards = [card("a"), card("b"), card("c")];
        const moved = moveCard(cards, "b", "applied", NOW);

        assert.deepEqual(moved.map((c) => c.jobId), ["b", "a", "c"]);
        assert.equal(moved[0]!.stage, "applied");
        assert.equal(moved[0]!.stageChangedAt, NOW);
        assert.equal(moved[0]!.appliedAt, NOW, "first time past saved");
        assert.equal(moved[1], cards[0], "the others are untouched");
        assert.equal(cards[1]!.stage, "saved", "the input is not changed");
    });

    test("keeps the first applied time, also when moving back to saved", () => {
        const first = "2026-12-01T00:00:00.000Z";
        const cards = [card("a", { stage: "interviewing", appliedAt: first })];
        assert.equal(moveCard(cards, "a", "offer", NOW)[0]!.appliedAt, first);
        assert.equal(moveCard(cards, "a", "saved", NOW)[0]!.appliedAt, first);
    });

    test("an unknown job leaves the list as it was", () => {
        const cards = [card("a")];
        assert.deepEqual(moveCard(cards, "zzz", "applied", NOW), cards);
    });
});

describe("rollback helpers", () => {
    test("removeCard drops only that card", () => {
        assert.deepEqual(removeCard([card("a"), card("b")], "a").map((c) => c.jobId), ["b"]);
    });

    test("restoreCard puts a moved card back as it was", () => {
        const before = card("a", { stage: "applied", appliedAt: NOW });
        const moved = moveCard([before, card("b")], "a", "closed", NOW);
        const restored = restoreCard(moved, before);
        assert.deepEqual(restored.find((c) => c.jobId === "a"), before);
        assert.equal(restored.length, 2);
    });

    test("restoreCard brings back a removed card", () => {
        const before = card("a");
        const restored = restoreCard(removeCard([before, card("b")], "a"), before);
        assert.deepEqual(restored.map((c) => c.jobId).sort(), ["a", "b"]);
    });

    test("replaceCard takes the server's version of a card", () => {
        const server = card("a", { stage: "applied", stageChangedAt: "2026-12-30T12:00:01.000Z" });
        assert.deepEqual(replaceCard([card("a"), card("b")], server)[0], server);
    });
});

describe("countByStage", () => {
    test("counts every stage, zero included", () => {
        const counts = countByStage([card("a"), card("b", { stage: "applied" }), card("c", { stage: "applied" })]);
        assert.deepEqual(counts, { saved: 1, applied: 2, interviewing: 0, offer: 0, closed: 0 });
    });
});

describe("movedLabel", () => {
    const now = new Date(NOW);
    test("says when the card last moved, in days", () => {
        assert.equal(movedLabel("2026-12-30T08:00:00.000Z", now), "Today");
        assert.equal(movedLabel("2026-12-29T20:00:00.000Z", now), "Yesterday");
        assert.equal(movedLabel("2026-12-26T12:00:00.000Z", now), "4d ago");
        assert.equal(movedLabel("2026-11-02T12:00:00.000Z", now), "2 Nov");
    });

    test("a card that never moved has no label", () => {
        assert.equal(movedLabel(null, now), null);
    });
});
