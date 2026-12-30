import { getApplicationsModule } from "@/backend/modules/applications";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { Application } from "@/shared/contracts/applications";

/**
 * GET /api/v1/applications
 *
 * The signed-in member's board: every bookmarked job and every job they moved
 * past Saved. Contract: `@/shared/contracts/applications`.
 */
export const dynamic = "force-dynamic";

export const GET = withMiddlewares(
    { label: "applications.list", auth: "required" },
    async ({ user }): Promise<Application[]> => getApplicationsModule().list.execute(user.id),
);
