import { getNotificationsModule } from "@/backend/modules/notifications";
import { notificationSettingsSchema } from "@/backend/modules/notifications/validation/notification-settings-schema";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { NotificationSettings } from "@/shared/contracts/notifications";

/**
 * PUT /api/v1/notifications/settings
 *
 * Settings → Notifications: the "New matching jobs" switch.
 * Contract: `@/shared/contracts/notifications`.
 */
export const dynamic = "force-dynamic";

export const PUT = withMiddlewares(
    { label: "notifications.settings", auth: "required", body: notificationSettingsSchema },
    async ({ user, body }): Promise<NotificationSettings> => getNotificationsModule().saveSettings.execute(user.id, body),
);
