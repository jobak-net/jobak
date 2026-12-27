import { jobBookmarkApiPath, type JobBookmark } from "@/shared/contracts/jobs";
import { MATCHES_REFRESH_API_PATH, type MatchesRefreshResult } from "@/shared/contracts/matches";
import { clientFetch, unwrap } from "@/frontend/shared/api";

/*************** Mutations ***************/

/**
 * Bookmarks a job, or removes the bookmark: `PUT /api/v1/jobs/{jobId}/bookmark`.
 *
 * Sends the value wanted, not "toggle", so a repeated call can't undo itself.
 * Resolves with what the server stored; throws an `ApiError` otherwise.
 */
export async function setBookmark({ jobId, bookmarked }: { jobId: string; bookmarked: boolean }): Promise<JobBookmark> {
    return unwrap(
        await clientFetch<JobBookmark>(jobBookmarkApiPath(jobId), { method: "PUT", body: { bookmarked } satisfies JobBookmark }),
    );
}

/**
 * Scores the member's new candidate jobs with their own AI key:
 * `POST /api/v1/matches/refresh`. Resolves with what this round scored;
 * throws an `ApiError` otherwise (`ai-not-connected` without a key).
 */
export async function refreshMatches(): Promise<MatchesRefreshResult> {
    return unwrap(await clientFetch<MatchesRefreshResult>(MATCHES_REFRESH_API_PATH, { method: "POST" }));
}
