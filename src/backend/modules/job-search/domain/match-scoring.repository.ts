import type { ScoredMatch, ScoringJob } from "./match-scoring";

/**
 * Where scoring reads candidates and writes scores. A port, so the use case
 * never names a table and can be exercised without Postgres.
 */
export interface MatchScoringRepository {
    /** Up to `limit` active jobs worth scoring for the user, none already scored (`match_candidate_jobs`). */
    candidates(userId: string, limit: number): Promise<ScoringJob[]>;

    /** Stores scores, keeping the user's bookmarks and applied marks. */
    saveScores(userId: string, matches: ScoredMatch[]): Promise<void>;
}
