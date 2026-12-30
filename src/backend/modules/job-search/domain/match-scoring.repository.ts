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

    /**
     * Marks jobs the model gave no score as looked at (`scored_at` set, `score`
     * left null), so they leave the candidates instead of being sent again on
     * every refresh. Keeps bookmarks and applied marks, and any earlier score.
     */
    setAside(userId: string, jobIds: string[]): Promise<void>;
}
