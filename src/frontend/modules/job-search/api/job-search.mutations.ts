"use client";

import { useGenericMutation } from "@/frontend/shared/api";
import type { MatchesRefreshResult } from "@/shared/contracts/matches";

import { refreshMatches, setBookmark } from "./job-search.api";

/**
 * Bookmarks a job or removes the bookmark. Rejects with an `ApiError` (shared
 * code and message).
 *
 * Nothing to invalidate: the job lists are loaded on the server
 * (`loaders/jobs.ts`), and each dashboard page fetches them fresh.
 */
export const useSetBookmark = () => useGenericMutation({ mutationFn: setBookmark });

/**
 * Scores new candidate jobs with the member's own AI key. Rejects with an
 * `ApiError`. The lists are server-loaded, so the caller refreshes the route
 * (`router.refresh()`) when something was scored.
 */
export const useRefreshMatches = () => useGenericMutation<void, MatchesRefreshResult>({ mutationFn: () => refreshMatches() });
