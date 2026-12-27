import assert from "node:assert/strict";
import { test } from "node:test";

import { SubmitFeedbackUseCase } from "@/backend/modules/feedback/application/submit-feedback.use-case";
import type { NewFeedback } from "@/backend/modules/feedback/domain/feedback";
import type { FeedbackNotifier } from "@/backend/modules/feedback/domain/feedback-notifier";

const NOW = 1_000_000;
const INPUT = { category: "bug" as const, message: "The matches page is empty.", openedAt: NOW - 60_000 };

function setup(notify: FeedbackNotifier["notify"] = async () => {}) {
    const stored: NewFeedback[] = [];
    const notified: NewFeedback[] = [];
    const useCase = new SubmitFeedbackUseCase(
        { add: async (entry) => void stored.push(entry) },
        { notify: async (entry) => { notified.push(entry); await notify(entry); } },
        () => NOW,
    );
    return { useCase, stored, notified };
}

test("stored feedback is passed on to the notifier", async () => {
    const { useCase, stored, notified } = setup();
    const receipt = await useCase.execute({ input: INPUT, userId: "user_1" });
    assert.deepEqual(receipt, { received: true });
    assert.equal(stored.length, 1);
    assert.deepEqual(notified, stored);
});

test("a failed notification still answers received", async (t) => {
    t.mock.method(console, "warn", () => {});
    const { useCase, stored } = setup(async () => { throw new Error("telegram down"); });
    assert.deepEqual(await useCase.execute({ input: INPUT, userId: null }), { received: true });
    assert.equal(stored.length, 1);
});

test("a bot's submission is neither stored nor notified", async () => {
    const { useCase, stored, notified } = setup();
    await useCase.execute({ input: { ...INPUT, website: "spam.example" }, userId: null });
    await useCase.execute({ input: { ...INPUT, openedAt: NOW - 500 }, userId: null });
    assert.equal(stored.length, 0);
    assert.equal(notified.length, 0);
});

test("feedback the database refuses is not notified", async () => {
    const notified: NewFeedback[] = [];
    const useCase = new SubmitFeedbackUseCase(
        { add: async () => { throw new Error("flood guard"); } },
        { notify: async (entry) => void notified.push(entry) },
        () => NOW,
    );
    await assert.rejects(useCase.execute({ input: INPUT, userId: null }), /flood guard/);
    assert.equal(notified.length, 0);
});
