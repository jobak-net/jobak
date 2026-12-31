import { NEW_MATCHES_PREVIEW_LIMIT, type NotificationsResponse } from "@/shared/contracts/notifications";

import type { NotificationRepository } from "../domain/notification.repository";

/**
 * What the bell shows — `GET /api/v1/notifications`.
 *
 * A first visit only starts the count: everything already in the pool would
 * otherwise arrive as "1,240 new jobs".
 */
export class GetNotificationsUseCase {
    constructor(private readonly notifications: NotificationRepository) {}

    async execute(userId: string): Promise<NotificationsResponse> {
        const { newMatches, seenAt } = await this.notifications.state(userId);

        if (!newMatches) {
            return { newMatches: { enabled: false, count: 0, since: seenAt?.toISOString() ?? null, latest: [] } };
        }

        if (!seenAt) {
            const startedAt = await this.notifications.markSeen(userId);
            return { newMatches: { enabled: true, count: 0, since: startedAt.toISOString(), latest: [] } };
        }

        const { count, latest } = await this.notifications.newMatches(userId, seenAt, NEW_MATCHES_PREVIEW_LIMIT);
        return { newMatches: { enabled: true, count, since: seenAt.toISOString(), latest } };
    }
}
