import { getJobSearchModule } from "@/backend/modules/job-search";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { MatchesRefreshResult } from "@/shared/contracts/matches";

/**
 * POST /api/v1/matches/refresh
 *
 * Scores the signed-in member's new candidate jobs with their own AI key.
 * Contract: `@/shared/contracts/matches` — 200 `MatchesRefreshResult`,
 * 401 signed out, 409 `ai-not-connected`, 422 key or model refused,
 * 429 rate-limited, 503 the provider or database failed.
 */
export const dynamic = "force-dynamic";

export const POST = withMiddlewares(
  { label: "matches.refresh", auth: "required", rateLimit: "matches.refresh" },
  async ({ user }): Promise<MatchesRefreshResult> => getJobSearchModule().scoreMatches.execute(user.id),
);
