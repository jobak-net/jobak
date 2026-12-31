"use client";

import { useGenericMutation } from "@/frontend/shared/api";

import { contributeJobs } from "./job-contributions.api";

/**
 * Adds a site's results to the shared job pool. Called once per site as each
 * finishes, so use `mutateAsync` and its promise: `mutate`'s own callbacks
 * only fire for the last call. Rejects with an `ApiError`.
 */
export const useContributeJobs = () => useGenericMutation({ mutationFn: contributeJobs });
