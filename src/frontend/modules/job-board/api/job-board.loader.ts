import "server-only";

import { cache } from "react";

import { serverFetch } from "@/frontend/shared/api/server";
import {
  JOB_BOARD_API_PATH,
  jobBoardJobApiPath,
  type JobBoardPage,
  type JobBoardQuery,
  type PublicJob,
} from "@/shared/contracts/job-board";

import { jobLookupFrom, type JobLookup } from "../lib/job-lookup";

/**
 * One page of the board for `/jobs` (`GET /api/v1/job-board`). The visitor's
 * cookie goes with it, so a signed-in member also sees the jobs members found.
 *
 * Empty when it couldn't be read, as before: the page then says nothing
 * matches rather than failing. (`serverFetch` logs the failure.)
 */
export async function loadJobBoard(query: JobBoardQuery): Promise<JobBoardPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const search = params.toString();

  const result = await serverFetch<JobBoardPage>(search ? `${JOB_BOARD_API_PATH}?${search}` : JOB_BOARD_API_PATH);
  return result.kind === "ok" ? result.data : { jobs: [], total: 0, hiddenMemberJobs: 0 };
}

/**
 * One job for `/jobs/[slug]` (`GET /api/v1/job-board/{slug}`): found, gone
 * (404), members-only (401: a member found it, and the visitor isn't signed
 * in) or unavailable (`jobLookupFrom`).
 *
 * `cache`d for the request: `generateMetadata` and the page both ask for it,
 * and should cost one API call, not two.
 */
export const loadJobBoardJob = cache(async (slug: string): Promise<JobLookup> =>
  jobLookupFrom(await serverFetch<PublicJob>(jobBoardJobApiPath(slug))),
);
