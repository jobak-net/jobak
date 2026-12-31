import { clientFetch, unwrap } from "@/frontend/shared/api";
import {
    JOB_CONTRIBUTIONS_API_PATH,
    type JobContributionRequest,
    type JobContributionResult,
} from "@/shared/contracts/job-contributions";

/*************** Mutations ***************/

/**
 * Adds one site's results to the shared job pool: `POST /api/v1/job-contributions`.
 * Throws an `ApiError` when it isn't taken.
 */
export async function contributeJobs(request: JobContributionRequest): Promise<JobContributionResult> {
    return unwrap(await clientFetch<JobContributionResult>(JOB_CONTRIBUTIONS_API_PATH, { method: "POST", body: request }));
}
