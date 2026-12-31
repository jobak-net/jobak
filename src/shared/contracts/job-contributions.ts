/**
 * The contract of job contributions: jobs a member found on Find jobs
 * elsewhere, sent to the shared pool. Imports nothing (see `src/shared/README.md`).
 *
 *   POST /api/v1/job-contributions   (signed in)
 *     body JobContributionRequest    one site's results, at most 100 jobs
 *     200  JobContributionResult
 *     400  { error }                 a field out of bounds, a search title not in
 *                                    the catalogue, or a country not in the list
 *     401  { error }                 signed out
 *     429  { error }                 rate-limited (the `job-contributions` policy)
 *
 * Contributed jobs are seen by signed-in members only. Who sent them is never
 * part of any answer.
 */

export const JOB_CONTRIBUTIONS_API_PATH = "/api/v1/job-contributions";

/** The most jobs one request carries: the most one site returns. */
export const JOB_CONTRIBUTION_MAX_JOBS = 100;

/** One job as the site listed it. */
export interface ContributedJob {
  title: string;
  /** Jobs without one are dropped: every job in the pool names its company. */
  company: string | null;
  location: string | null;
  /** The original listing, absolute http(s). */
  url: string;
  /** ISO date the site gave, or null. */
  postedAt: string | null;
  salary: string | null;
}

export interface JobContributionRequest {
  /** What the member searched: a catalogue title and an ISO 3166-1 alpha-2 country. */
  search: { title: string; country: string };
  /** The job site's id in Find jobs elsewhere's catalogue, e.g. `wuzzuf`. */
  site: string;
  jobs: ContributedJob[];
}

export interface JobContributionResult {
  /** Jobs in the request. */
  received: number;
  /** Jobs that went into the pool as new; the rest were dropped or already there. */
  added: number;
}
