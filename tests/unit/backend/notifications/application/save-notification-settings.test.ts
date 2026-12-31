import assert from "node:assert/strict";
import { test } from "node:test";

import { SaveNotificationSettingsUseCase } from "@/backend/modules/notifications/application/save-notification-settings.use-case";

import { fakeRepository } from "../fake-repository";

const LONG_AGO = new Date("2026-11-01T00:00:00.000Z");

test("switching back on counts from now, not from the last visit weeks ago", async () => {
    const { repository, calls } = fakeRepository({ newMatches: false, seenAt: LONG_AGO });

    const answer = await new SaveNotificationSettingsUseCase(repository).execute("user-1", { newMatches: true });

    assert.deepEqual(calls.save, [["user-1", true, true]]);
    assert.deepEqual(answer, { newMatches: true });
});

test("saving on while already on keeps the last visit", async () => {
    const { repository, calls } = fakeRepository({ newMatches: true, seenAt: LONG_AGO });

    await new SaveNotificationSettingsUseCase(repository).execute("user-1", { newMatches: true });

    assert.deepEqual(calls.save, [["user-1", true, false]]);
});

test("switching off just stores it", async () => {
    const { repository, calls } = fakeRepository({ newMatches: true, seenAt: LONG_AGO });

    const answer = await new SaveNotificationSettingsUseCase(repository).execute("user-1", { newMatches: false });

    assert.deepEqual(calls.save, [["user-1", false, false]]);
    assert.deepEqual(answer, { newMatches: false });
});
