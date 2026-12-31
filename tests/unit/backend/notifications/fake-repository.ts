import type { NotificationRepository } from "@/backend/modules/notifications/domain/notification.repository";
import type { NewMatchJob } from "@/shared/contracts/notifications";

/** An in-memory NotificationRepository that records what the use cases asked of it. */
export function fakeRepository(
    state: { newMatches: boolean; seenAt: Date | null },
    found: { count: number; latest: NewMatchJob[] } = { count: 0, latest: [] },
) {
    const calls = {
        markSeen: [] as string[],
        save: [] as [string, boolean, boolean][],
        newMatches: [] as [string, Date, number][],
    };
    const markedAt = new Date("2026-12-31T12:00:00.000Z");
    const repository: NotificationRepository = {
        state: async () => state,
        markSeen: async (userId) => {
            calls.markSeen.push(userId);
            return markedAt;
        },
        save: async (userId, newMatches, resetSeen) => {
            calls.save.push([userId, newMatches, resetSeen]);
        },
        newMatches: async (userId, since, limit) => {
            calls.newMatches.push([userId, since, limit]);
            return found;
        },
    };
    return { repository, calls, markedAt };
}
