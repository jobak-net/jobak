import { getNotificationsModule } from "@/backend/modules/notifications";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { NotificationsSeen } from "@/shared/contracts/notifications";

/**
 * POST /api/v1/notifications/seen
 *
 * The member opened the bell: what it showed is no longer new.
 * Contract: `@/shared/contracts/notifications`.
 */
export const dynamic = "force-dynamic";

export const POST = withMiddlewares(
    { label: "notifications.seen", auth: "required" },
    async ({ user }): Promise<NotificationsSeen> => getNotificationsModule().markSeen.execute(user.id),
);
