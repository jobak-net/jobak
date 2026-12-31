import type { NotificationSettings } from "@/shared/contracts/notifications";

import type { NotificationRepository } from "../domain/notification.repository";

/**
 * Settings → Notifications — `PUT /api/v1/notifications/settings`.
 *
 * Switching "new matches" back on starts the count from that moment: after
 * weeks off, everything since the last visit isn't news.
 */
export class SaveNotificationSettingsUseCase {
    constructor(private readonly notifications: NotificationRepository) {}

    async execute(userId: string, settings: NotificationSettings): Promise<NotificationSettings> {
        const current = await this.notifications.state(userId);
        const switchedOn = settings.newMatches && !current.newMatches;
        await this.notifications.save(userId, settings.newMatches, switchedOn);
        return { newMatches: settings.newMatches };
    }
}
