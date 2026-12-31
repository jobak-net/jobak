import { getJobBoardModule } from "@/backend/modules/job-board";
import { jobBoardQuerySchema } from "@/backend/modules/job-board/validation/job-board-query-schema";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { JobBoardPage } from "@/shared/contracts/job-board";

/**
 * GET /api/v1/job-board?region&workplace&q&category&page&limit
 *
 * The public job board: one page of listings and the total. Anyone may call
 * it; signed in, it also lists the jobs members found. Contract:
 * `@/shared/contracts/job-board`.
 */
export const dynamic = "force-dynamic";

export const GET = withMiddlewares(
  { label: "job-board.list", auth: "optional", rateLimit: "job-board", query: jobBoardQuerySchema },
  async ({ user, query }): Promise<JobBoardPage> => getJobBoardModule().list.execute(query, { signedIn: user !== null }),
);
