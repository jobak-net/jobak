import "server-only";

import { query } from "@/backend/shared/database";

import type { ScoredMatch, ScoringJob } from "../domain/match-scoring";
import type { MatchScoringRepository } from "../domain/match-scoring.repository";

interface CandidateRow {
    id: string;
    title: string;
    company: string;
    location: string | null;
    job_type: string | null;
    description: string | null;
}

/**
 * Candidates and scores over the app's Postgres connection. Always scoped by
 * the verified `userId`; nothing here takes an id from a request.
 */
export class PgMatchScoringRepository implements MatchScoringRepository {
    async candidates(userId: string, limit: number): Promise<ScoringJob[]> {
        // match_candidate_jobs (012) narrows the pool by the user's titles,
        // countries and work modes, and leaves out jobs already scored for them.
        const rows = await query<CandidateRow>(
            `SELECT id, title, company, location, job_type, description FROM match_candidate_jobs($1, $2)`,
            [userId, limit],
        );
        return rows.map((row) => ({
            id: row.id,
            title: row.title,
            company: row.company,
            location: row.location,
            jobType: row.job_type,
            description: row.description,
        }));
    }

    async saveScores(userId: string, matches: ScoredMatch[]): Promise<void> {
        if (matches.length === 0) return;

        const values: unknown[] = [userId];
        const rows = matches.map((match) => {
            values.push(match.jobId, match.score, match.matchReason, match.techStack, match.seniority, match.isRelevant);
            const n = values.length;
            return `($1, $${n - 5}, $${n - 4}, $${n - 3}, $${n - 2}::text[], $${n - 1}, $${n}, now())`;
        });

        // Never names is_bookmarked / is_applied: a score must not undo what the member marked.
        await query(
            `INSERT INTO user_job_matches (user_id, job_id, score, match_reason, tech_stack, seniority, is_relevant, scored_at)
             VALUES ${rows.join(", ")}
             ON CONFLICT (user_id, job_id) DO UPDATE
               SET score        = EXCLUDED.score,
                   match_reason = EXCLUDED.match_reason,
                   tech_stack   = EXCLUDED.tech_stack,
                   seniority    = EXCLUDED.seniority,
                   is_relevant  = EXCLUDED.is_relevant,
                   scored_at    = EXCLUDED.scored_at`,
            values,
        );
    }

    async setAside(userId: string, jobIds: string[]): Promise<void> {
        if (jobIds.length === 0) return;

        // A row may already exist (a bookmark made before scoring): only its
        // timestamp changes, never its marks or a score it already has.
        await query(
            `INSERT INTO user_job_matches (user_id, job_id, scored_at)
             SELECT $1, job_id, now() FROM unnest($2::uuid[]) AS job_id
             ON CONFLICT (user_id, job_id) DO UPDATE SET scored_at = COALESCE(user_job_matches.scored_at, EXCLUDED.scored_at)`,
            [userId, jobIds],
        );
    }
}
