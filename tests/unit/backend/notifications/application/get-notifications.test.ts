import assert from "node:assert/strict";
import { test } from "node:test";

import { GetNotificationsUseCase } from "@/backend/modules/notifications/application/get-notifications.use-case";
import { NEW_MATCHES_PREVIEW_LIMIT } from "@/shared/contracts/notifications";

import { fakeRepository } from "../fake-repository";

const JOB = { id: "job-1", title: "Frontend Engineer", company: "Acme", location: "Dubai" };

test("switched off: nothing to show, and no count is run", async () => {
    const { repository, calls } = fakeRepository({ newMatches: false, seenAt: new Date("2026-12-30T00:00:00.000Z") });

    const answer = await new GetNotificationsUseCase(repository).execute("user-1");

    assert.deepEqual(answer.newMatches, { enabled: false, count: 0, since: "2026-12-30T00:00:00.000Z", latest: [] });
    assert.deepEqual(calls.newMatches, []);
    assert.deepEqual(calls.markSeen, []);
});

test("first visit: counting starts now, so nothing is new yet", async () => {
    const { repository, calls, markedAt } = fakeRepository({ newMatches: true, seenAt: null });

    const answer = await new GetNotificationsUseCase(repository).execute("user-1");

    assert.deepEqual(calls.markSeen, ["user-1"]);
    assert.deepEqual(calls.newMatches, []);
    assert.deepEqual(answer.newMatches, { enabled: true, count: 0, since: markedAt.toISOString(), latest: [] });
});

test("after a visit: counts the jobs since then, with the preview limit", async () => {
    const seenAt = new Date("2026-12-30T08:00:00.000Z");
    const { repository, calls } = fakeRepository({ newMatches: true, seenAt }, { count: 12, latest: [JOB] });

    const answer = await new GetNotificationsUseCase(repository).execute("user-1");

    assert.deepEqual(calls.newMatches, [["user-1", seenAt, NEW_MATCHES_PREVIEW_LIMIT]]);
    assert.equal(NEW_MATCHES_PREVIEW_LIMIT, 5);
    assert.deepEqual(answer.newMatches, { enabled: true, count: 12, since: seenAt.toISOString(), latest: [JOB] });
});
