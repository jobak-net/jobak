import type { Job } from "@/shared/contracts/jobs";

/**
 * Whether the list holds jobs nothing has scored yet (`score: null`), so the
 * page should ask the server to score them. Sample jobs never count: they are
 * a preview, not the member's pool.
 */
export function hasUnscored(jobs: Job[], sample: boolean): boolean {
  return !sample && jobs.some((job) => job.score === null);
}
