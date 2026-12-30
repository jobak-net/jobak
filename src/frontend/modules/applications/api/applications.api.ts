import { clientFetch, unwrap } from "@/frontend/shared/api";
import {
    applicationApiPath,
    type Application,
    type ApplicationMove,
    type ApplicationRemoval,
    type ApplicationStage,
} from "@/shared/contracts/applications";

/*************** Mutations ***************/

/**
 * Moves a job to a stage: `PUT /api/v1/applications/{jobId}`. Resolves with
 * the stored card; throws an `ApiError` otherwise.
 */
export async function moveApplication({ jobId, stage }: { jobId: string; stage: ApplicationStage }): Promise<Application> {
    return unwrap(
        await clientFetch<Application>(applicationApiPath(jobId), { method: "PUT", body: { stage } satisfies ApplicationMove }),
    );
}

/** Takes a job off the board: `DELETE /api/v1/applications/{jobId}`. Throws an `ApiError` on failure. */
export async function removeApplication({ jobId }: { jobId: string }): Promise<ApplicationRemoval> {
    return unwrap(await clientFetch<ApplicationRemoval>(applicationApiPath(jobId), { method: "DELETE" }));
}
