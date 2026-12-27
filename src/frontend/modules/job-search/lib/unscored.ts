import type { Job } from "@/shared/contracts/jobs";

/**
 * Whether the list holds jobs nothing has scored yet (`score: null`), so the
 * page should ask the server to score them. Sample jobs never count: they are
 * a preview, not the member's pool.
 */
export function hasUnscored(jobs: Job[], sample: boolean): boolean {
  return !sample && jobs.some((job) => job.score === null);
}

/**
 * Whether the page asks for scores as it opens. Only with an AI key: without
 * one the request is refused (`ai-not-connected`), and asking anyway sent one
 * refused request per dashboard visit. The button still asks on demand, and
 * shows the message with a link to Settings.
 */
export function scoresOnOpen(jobs: Job[], sample: boolean, aiConnected: boolean): boolean {
  return aiConnected && hasUnscored(jobs, sample);
}
