import type { NotificationsSeen } from "@/shared/contracts/notifications";

import type { NotificationRepository } from "../domain/notification.repository";

/** The member opened the bell — `POST /api/v1/notifications/seen`. */
export class MarkNotificationsSeenUseCase {
    constructor(private readonly notifications: NotificationRepository) {}

    async execute(userId: string): Promise<NotificationsSeen> {
        const seenAt = await this.notifications.markSeen(userId);
        return { seenAt: seenAt.toISOString() };
    }
}
