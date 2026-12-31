import { getNotificationsModule } from "@/backend/modules/notifications";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { NotificationsResponse } from "@/shared/contracts/notifications";

/**
 * GET /api/v1/notifications
 *
 * What the dashboard bell shows: the jobs matching the member that arrived
 * since they last opened it. Contract: `@/shared/contracts/notifications`.
 */
export const dynamic = "force-dynamic";

export const GET = withMiddlewares(
    { label: "notifications.get", auth: "required" },
    async ({ user }): Promise<NotificationsResponse> => getNotificationsModule().get.execute(user.id),
);
