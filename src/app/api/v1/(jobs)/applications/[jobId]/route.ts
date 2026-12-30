import { getApplicationsModule } from "@/backend/modules/applications";
import { applicationMoveSchema } from "@/backend/modules/applications/validation/application-move-schema";
import { applicationParamsSchema } from "@/backend/modules/applications/validation/application-params-schema";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { Application, ApplicationRemoval } from "@/shared/contracts/applications";

/**
 * PUT    /api/v1/applications/[jobId]  — moves a job to a stage (`ApplicationMove`).
 * DELETE /api/v1/applications/[jobId]  — takes it off the board: no stage, no bookmark.
 *
 * Contract: `@/shared/contracts/applications`.
 */
export const dynamic = "force-dynamic";

export const PUT = withMiddlewares(
    { label: "applications.move", auth: "required", params: applicationParamsSchema, body: applicationMoveSchema },
    async ({ user, params, body }): Promise<Application> =>
        getApplicationsModule().move.execute(user.id, params.jobId, body.stage),
);

export const DELETE = withMiddlewares(
    { label: "applications.remove", auth: "required", params: applicationParamsSchema },
    async ({ user, params }): Promise<ApplicationRemoval> => getApplicationsModule().remove.execute(user.id, params.jobId),
);
