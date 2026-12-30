/**
 * The contract of `GET /api/v1/jobs`: the jobs worth showing the signed-in
 * user. Imports nothing (see `src/shared/README.md`).
 *
 *   200  Job[]       best matches first; empty until the user has preferences
 *   401  { error }   nobody is signed in
 *   503  { error }   couldn't read the jobs
 */

export const JOBS_API_PATH = "/api/v1/jobs";

/**
 * `PUT /api/v1/jobs/{jobId}/bookmark` — saves whether the user has bookmarked
 * a job. Body and answer are both a `JobBookmark`.
 *
 *   200  JobBookmark   what is stored now
 *   400  { error }     not a job id, or no `bookmarked` boolean
 *   401  { error }     nobody is signed in
 *   404  { error }     no such job
 *
 * It sets the value rather than toggling it, so sending it twice (a double
 * click, a retry) leaves the same answer instead of undoing itself.
 */
export const jobBookmarkApiPath = (jobId: string) => `${JOBS_API_PATH}/${encodeURIComponent(jobId)}/bookmark`;

export interface JobBookmark {
  bookmarked: boolean;
}

export type JobType = "full-time" | "part-time" | "freelance" | "contract";

/**
 * A source's display name, straight from the `sources` table.
 *
 * Deliberately not a union: the collectors add sources over time, and a fixed
 * list meant every new one fell back to whichever name happened to be first.
 * Unknown names get a neutral chip colour rather than the wrong label.
 */
export type Source = string;

/** What the posting says about being in an office — distinct from contract type. */
export type Workplace = "remote" | "onsite" | "hybrid";

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  /**
   * The contract (full time, freelance…), or `null` when it isn't known. No
   * source is collected for it yet, so today it is always `null`; it used to be
   * "full-time" on every job, which told members something no posting said.
   */
  type: JobType | null;
  /** Remote / onsite / hybrid, as collected. */
  workplace: Workplace;
  salary: string;
  /**
   * The AI match score, 0-100 — or `null` when nothing has scored this yet.
   *
   * Nullable on purpose. The dashboard lists jobs straight from the shared pool
   * alongside scored ones, and collapsing "unscored" to `0` made every new
   * listing look like a terrible match instead of a pending one.
   */
  score: number | null;
  source: Source;
  link: string;
  postedAt: string;
  bookmarked: boolean;
  remote?: boolean;
  tags?: string[];
  /**
   * Sanitised HTML, not plain text.
   *
   * Descriptions keep their headings and bullet lists now; they used to be
   * flattened to one unbroken paragraph. Always passed through
   * `sanitizeDescription` server-side before it reaches a component.
   */
  description?: string;
  /** The scorer's one-line reason, when it has run. */
  matchReasons?: string[];
}
