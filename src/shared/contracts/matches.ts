/**
 * The contract of `POST /api/v1/matches/refresh`: scores the signed-in member's
 * new candidate jobs with their own AI key. No body. Imports nothing (see
 * `src/shared/README.md`).
 *
 *   200  MatchesRefreshResult   what this round scored (zeros when there was nothing to score)
 *   401  { error, code }        nobody is signed in
 *   409  { error, code }        `ai-not-connected`: no AI key saved
 *   422  { error, code }        `ai-key-rejected`, `ai-model-unavailable`
 *   429  { error, code }        `rate-limited` (our limit) or `ai-provider-limited` (the provider's)
 *   503  { error, code }        the provider or the database failed
 *
 * Jobs scored before a provider error stay scored: each batch is saved as it
 * comes back.
 */

export const MATCHES_REFRESH_API_PATH = "/api/v1/matches/refresh";

export interface MatchesRefreshResult {
  /** Jobs that got a score this round. */
  scored: number;
  /** Jobs sent to the model whose score couldn't be read; they stay candidates for the next round. */
  skipped: number;
  /** Whether unscored candidates are left, so the page can offer another round. */
  remaining: boolean;
}
