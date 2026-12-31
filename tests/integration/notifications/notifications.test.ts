import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import { GET as getNotifications } from "@/app/api/v1/(account)/notifications/route";
import { POST as markSeen } from "@/app/api/v1/(account)/notifications/seen/route";
import { PUT as saveSettings } from "@/app/api/v1/(account)/notifications/settings/route";
import { getPool } from "@/backend/shared/database";
import type { NotificationSettings, NotificationsResponse } from "@/shared/contracts/notifications";

import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";
import { seedJob } from "../../support/jobs";
import { createUser } from "../../support/users";

async function bell(): Promise<NotificationsResponse["newMatches"]> {
    const response = await call<NotificationsResponse>(getNotifications, { path: "/api/v1/notifications" });
    assert.equal(response.status, 200);
    return response.body.newMatches;
}

function setNewMatches(value: unknown) {
    return call<NotificationSettings>(saveSettings, {
        method: "PUT",
        path: "/api/v1/notifications/settings",
        body: { newMatches: value },
    });
}

/** Moves every member's last visit back, so jobs seeded now count as new. */
async function lastVisitAnHourAgo(): Promise<void> {
    await getPool().query("UPDATE notification_settings SET seen_at = now() - interval '1 hour'");
}

describe("notifications", () => {
    useTestDatabase();

    // One database per file, and every call is the same local owner.
    beforeEach(async () => {
        const response = await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });
        assert.equal(response.status, 200);
    });

    afterEach(async () => {
        await getPool().query("DELETE FROM notification_settings");
        await getPool().query("DELETE FROM user_job_matches");
        await getPool().query("DELETE FROM jobs");
    });

    test("a first visit starts the count: nothing is new yet", async () => {
        await seedJob({ title: "Software Developer" });

        const notice = await bell();
        assert.equal(notice.enabled, true);
        assert.equal(notice.count, 0);
        assert.deepEqual(notice.latest, []);
        assert.ok(notice.since && Date.parse(notice.since) > Date.now() - 60_000, "counting starts now");
        const rows = await getPool().query<{ seen_at: Date | null }>("SELECT seen_at FROM notification_settings");
        assert.equal(rows.rows.length, 1);
        assert.ok(rows.rows[0]!.seen_at, "last visit stored");
    });

    test("counts the matching jobs since the last visit, newest first", async () => {
        await bell();
        await lastVisitAnHourAgo();
        const first = await seedJob({ title: "Software Developer", company: "Acme" });
        const second = await seedJob({ title: "Senior Software Developer", company: "Globex" });
        await seedJob({ title: "Chef" });
        await getPool().query("UPDATE jobs SET created_at = now() - interval '5 minutes', location = 'Dubai' WHERE id = $1", [
            first.id,
        ]);

        const notice = await bell();
        assert.equal(notice.count, 2);
        assert.deepEqual(notice.latest, [
            { id: second.id, title: "Senior Software Developer", company: "Globex", location: "" },
            { id: first.id, title: "Software Developer", company: "Acme", location: "Dubai" },
        ]);
    });

    test("opening the bell marks them seen", async () => {
        await bell();
        await lastVisitAnHourAgo();
        await seedJob({ title: "Software Developer" });
        assert.equal((await bell()).count, 1);

        const seen = await call<{ seenAt: string }>(markSeen, { method: "POST", path: "/api/v1/notifications/seen" });
        assert.equal(seen.status, 200);
        assert.ok(Date.parse(seen.body.seenAt) > Date.now() - 60_000);
        assert.equal((await bell()).count, 0);
    });

    test("switched off, the bell says so and counts nothing; a bad value is refused", async () => {
        await bell();
        await lastVisitAnHourAgo();
        await seedJob({ title: "Software Developer" });

        const off = await setNewMatches(false);
        assert.equal(off.status, 200);
        assert.deepEqual(off.body, { newMatches: false });
        const notice = await bell();
        assert.equal(notice.enabled, false);
        assert.equal(notice.count, 0);

        assert.equal((await setNewMatches("yes")).status, 400);
    });

    test("switching back on counts from then, not from the last visit", async () => {
        await bell();
        await setNewMatches(false);
        await lastVisitAnHourAgo();
        const job = await seedJob({ title: "Software Developer" });
        await getPool().query("UPDATE jobs SET created_at = now() - interval '30 minutes' WHERE id = $1", [job.id]);

        await setNewMatches(true);

        const notice = await bell();
        assert.equal(notice.enabled, true);
        assert.equal(notice.count, 0);
    });

    test("another member's settings don't change this member's answer", async () => {
        await bell();
        await lastVisitAnHourAgo();
        await seedJob({ title: "Software Developer" });
        const other = await createUser("user_other_member");
        await getPool().query(
            "INSERT INTO notification_settings (user_id, new_matches, seen_at) VALUES ($1, false, now() - interval '30 days')",
            [other],
        );

        const notice = await bell();
        assert.equal(notice.enabled, true);
        assert.equal(notice.count, 1);
    });
});
