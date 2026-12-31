import "server-only";

import { GetNotificationsUseCase } from "./application/get-notifications.use-case";
import { MarkNotificationsSeenUseCase } from "./application/mark-notifications-seen.use-case";
import { SaveNotificationSettingsUseCase } from "./application/save-notification-settings.use-case";
import { PgNotificationRepository } from "./infrastructure/pg-notification.repository";

/**
 * The notifications module's composition root. Cached per process, versioned
 * so a running dev server rebuilds it when its shape changes.
 */
export interface NotificationsModule {
    /** What the bell shows — `GET /api/v1/notifications`. */
    get: GetNotificationsUseCase;
    /** The member opened the bell — `POST /api/v1/notifications/seen`. */
    markSeen: MarkNotificationsSeenUseCase;
    /** Settings → Notifications — `PUT /api/v1/notifications/settings`. */
    saveSettings: SaveNotificationSettingsUseCase;
}

const VERSION = 1;

const globalForNotifications = globalThis as unknown as {
    notificationsModule?: NotificationsModule;
    notificationsModuleVersion?: number;
};

export function getNotificationsModule(): NotificationsModule {
    if (!globalForNotifications.notificationsModule || globalForNotifications.notificationsModuleVersion !== VERSION) {
        const repository = new PgNotificationRepository();
        globalForNotifications.notificationsModule = {
            get: new GetNotificationsUseCase(repository),
            markSeen: new MarkNotificationsSeenUseCase(repository),
            saveSettings: new SaveNotificationSettingsUseCase(repository),
        };
        globalForNotifications.notificationsModuleVersion = VERSION;
    }
    return globalForNotifications.notificationsModule;
}
