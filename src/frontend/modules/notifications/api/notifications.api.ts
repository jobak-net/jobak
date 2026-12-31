import { clientFetch, unwrap } from "@/frontend/shared/api";
import {
    NOTIFICATIONS_API_PATH,
    NOTIFICATIONS_SEEN_API_PATH,
    NOTIFICATIONS_SETTINGS_API_PATH,
    type NotificationSettings,
    type NotificationsResponse,
    type NotificationsSeen,
} from "@/shared/contracts/notifications";

/** The bell's and Settings' query key: both read `GET /api/v1/notifications`. */
export const NOTIFICATIONS_QUERY_KEY = ["notifications"] as const;

/*************** Queries ***************/

/** What the bell shows: `GET /api/v1/notifications`. Throws an `ApiError` on failure. */
export async function fetchNotifications(): Promise<NotificationsResponse> {
    return unwrap(await clientFetch<NotificationsResponse>(NOTIFICATIONS_API_PATH));
}

/*************** Mutations ***************/

/** The member opened the bell: `POST /api/v1/notifications/seen`. */
export async function markNotificationsSeen(): Promise<NotificationsSeen> {
    return unwrap(await clientFetch<NotificationsSeen>(NOTIFICATIONS_SEEN_API_PATH, { method: "POST" }));
}

/** Settings → Notifications: `PUT /api/v1/notifications/settings`. */
export async function saveNotificationSettings(settings: NotificationSettings): Promise<NotificationSettings> {
    return unwrap(
        await clientFetch<NotificationSettings>(NOTIFICATIONS_SETTINGS_API_PATH, { method: "PUT", body: settings }),
    );
}
