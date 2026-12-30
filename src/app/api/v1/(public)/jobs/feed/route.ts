import { getJobBoardModule } from "@/backend/modules/job-board";
import { jobsFeedQuerySchema } from "@/backend/modules/job-board/validation/jobs-feed-query-schema";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { JobsFeedPage } from "@/shared/contracts/jobs-feed";

/**
 * GET /api/v1/jobs/feed?since&limit
 *
 * This install's job pool, page by page, for self-hosted installs to import.
 * Anyone may call it when JOBS_FEED_ENABLED is "true"; 404 otherwise.
 * Contract: `@/shared/contracts/jobs-feed`.
 */
export const dynamic = "force-dynamic";

export const GET = withMiddlewares(
  { label: "jobs.feed", auth: "none", rateLimit: "jobs-feed", query: jobsFeedQuerySchema },
  async ({ query }): Promise<JobsFeedPage> => getJobBoardModule().feed.execute(query),
);
