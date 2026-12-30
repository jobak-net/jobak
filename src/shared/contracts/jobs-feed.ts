/**
 * The contract of `GET /api/v1/jobs/feed?since&limit`: jobak.net's job pool,
 * page by page, for self-hosted installs to import into their own database
 * (their n8n "Import Jobak feed" workflow). Imports nothing (see
 * `src/shared/README.md`).
 *
 *   200  JobsFeedPage   jobs ordered by when they last changed, oldest first
 *   400  { error, code } `validation`: `limit` outside 1-500, or `since` isn't a cursor this feed gave out
 *   404  { error, code } `not-found`: this install doesn't publish a feed (JOBS_FEED_ENABLED isn't "true")
 *   429  { error, code } `rate-limited`
 *
 * Inactive jobs are included, so an importer can close them too. Jobs carry
 * no id: rows are keyed by `applyUrl`, and ids differ per install. Sources
 * and countries come as names (`sources.name`, ISO code) for the same reason.
 */

export const JOBS_FEED_API_PATH = "/api/v1/jobs/feed";
export const JOBS_FEED_DEFAULT_LIMIT = 200;
export const JOBS_FEED_MAX_LIMIT = 500;

export interface JobsFeedQuery {
  /** A `next` value from an earlier page; omit to start from the beginning. */
  since?: string;
  limit: number;
}

export interface FeedJob {
  title: string;
  company: string;
  location: string | null;
  jobType: "remote" | "onsite" | "hybrid" | null;
  /** Sanitised HTML. */
  description: string | null;
  applyUrl: string;
  salaryText: string | null;
  postedAtSource: string | null;
  techStack: string[];
  seniority: "junior" | "mid" | "senior" | "lead" | null;
  isRelevant: boolean;
  isActive: boolean;
  externalId: string | null;
  scrapedAt: string | null;
  /** When the job last changed, ISO with microseconds. */
  updatedAt: string;
  /** The source's key (`sources.name`, e.g. "wuzzuf"), or null when unattributed. */
  source: string | null;
  /** ISO 3166-1 alpha-2, or null when the job has no region. */
  countryCode: string | null;
}

export interface JobsFeedPage {
  jobs: FeedJob[];
  /** Where this page ended: pass it as `since` for the next page, and store it. Null only for an empty page. */
  next: string | null;
  /** Whether more jobs follow this page right now. */
  hasMore: boolean;
}
