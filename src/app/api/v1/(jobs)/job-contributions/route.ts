import { getJobContributionsModule } from "@/backend/modules/job-contributions";
import { jobContributionSchema } from "@/backend/modules/job-contributions/validation/job-contribution-schema";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { JobContributionResult } from "@/shared/contracts/job-contributions";

/**
 * POST /api/v1/job-contributions
 *
 * One site's results from the member's Find jobs elsewhere search, added to
 * the shared pool for other members. Contract: `@/shared/contracts/job-contributions`.
 */
export const POST = withMiddlewares(
  { label: "job-contributions.create", auth: "required", rateLimit: "job-contributions", body: jobContributionSchema },
  async ({ user, body }): Promise<JobContributionResult> => getJobContributionsModule().contribute.execute(user.id, body),
);
