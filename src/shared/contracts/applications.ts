/**
 * The contract of the applications tracker: the jobs a member follows from
 * saved to an answer. Imports nothing (see `src/shared/README.md`).
 *
 * A card is a job Jobak found for the member: one they bookmarked, or one
 * they moved past Saved. A job with a stage stays on the board even if its
 * bookmark is removed, and even after the posting closes.
 *
 *   GET    /api/v1/applications           200 Application[]   most recently moved first
 *   PUT    /api/v1/applications/{jobId}   200 Application     body: ApplicationMove
 *   DELETE /api/v1/applications/{jobId}   200 ApplicationRemoval
 *
 *   400  { error }   not a job id, or not a stage
 *   401  { error }   nobody is signed in
 *   404  { error }   no such job
 *
 * PUT sets the stage rather than stepping it, so a repeated request (double
 * click, retry) leaves the same answer. Moving back to `saved` bookmarks the
 * job; DELETE clears both the stage and the bookmark.
 */

export const APPLICATION_STAGES = ["saved", "applied", "interviewing", "offer", "closed"] as const;

export type ApplicationStage = (typeof APPLICATION_STAGES)[number];

/** The stage after `stage`, or null after the last one. */
export function nextStage(stage: ApplicationStage): ApplicationStage | null {
  return APPLICATION_STAGES[APPLICATION_STAGES.indexOf(stage) + 1] ?? null;
}

export interface Application {
  jobId: string;
  title: string;
  company: string;
  /** Empty when the posting names no place. */
  location: string;
  /** The posting's apply link. */
  link: string;
  stage: ApplicationStage;
  /** When the card last moved; null for a job only bookmarked. */
  stageChangedAt: string | null;
  /** The first time it moved past Saved; kept when it moves back. */
  appliedAt: string | null;
}

export interface ApplicationMove {
  stage: ApplicationStage;
}

export interface ApplicationRemoval {
  removed: true;
}

export const APPLICATIONS_API_PATH = "/api/v1/applications";

export const applicationApiPath = (jobId: string) => `${APPLICATIONS_API_PATH}/${encodeURIComponent(jobId)}`;
