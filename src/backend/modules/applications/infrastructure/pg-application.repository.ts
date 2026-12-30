import "server-only";

import { query, queryOne } from "@/backend/shared/database";
import { NotFoundError } from "@/backend/shared/exceptions";
import type { Application, ApplicationStage } from "@/shared/contracts/applications";

import type { ApplicationRepository } from "../domain/application.repository";

/** Postgres' `foreign_key_violation`: here, a `job_id` with no row in `jobs`. */
const FOREIGN_KEY_VIOLATION = "23503";

interface CardRow {
    job_id: string;
    title: string;
    company: string;
    location: string | null;
    apply_url: string;
    application_stage: Exclude<ApplicationStage, "saved"> | null;
    stage_changed_at: Date | null;
    applied_at: Date | null;
}

/** One card: the member's row on `user_job_matches` joined with its job, whether or not the posting is still open. */
const CARD_COLUMNS = `m.job_id, j.title, j.company, j.location, j.apply_url,
                      m.application_stage, m.stage_changed_at, m.applied_at`;

/**
 * Applications live on `user_job_matches` (migration 032): Saved is a
 * bookmark with no stage, the other four are `application_stage`.
 *
 * Every query is scoped by `user_id`. Moves are upserts, like bookmarks: a
 * pool job the matcher hasn't scored has no match row yet.
 */
export class PgApplicationRepository implements ApplicationRepository {
    async list(userId: string): Promise<Application[]> {
        const rows = await query<CardRow>(
            `SELECT ${CARD_COLUMNS}
               FROM user_job_matches m
               JOIN jobs j ON j.id = m.job_id
              WHERE m.user_id = $1
                AND (m.is_bookmarked OR m.application_stage IS NOT NULL)
              ORDER BY COALESCE(m.stage_changed_at, m.created_at) DESC, m.job_id`,
            [userId],
        );
        return rows.map(toCard);
    }

    async move(userId: string, jobId: string, stage: ApplicationStage): Promise<Application> {
        // Saved: no stage, bookmarked. Past it: the stage, applied, and the first applied time kept.
        const stored = stage === "saved" ? null : stage;
        try {
            await query(
                `INSERT INTO user_job_matches (user_id, job_id, is_bookmarked, application_stage, is_applied, applied_at, stage_changed_at)
                 VALUES ($1, $2, $3::text IS NULL, $3, $3::text IS NOT NULL, CASE WHEN $3::text IS NULL THEN NULL ELSE now() END, now())
                 ON CONFLICT (user_id, job_id) DO UPDATE SET
                   is_bookmarked     = CASE WHEN $3::text IS NULL THEN true ELSE user_job_matches.is_bookmarked END,
                   application_stage = $3,
                   is_applied        = $3::text IS NOT NULL,
                   applied_at        = CASE WHEN $3::text IS NULL THEN user_job_matches.applied_at
                                            ELSE COALESCE(user_job_matches.applied_at, now()) END,
                   stage_changed_at  = now()`,
                [userId, jobId, stored],
            );
        } catch (error) {
            if ((error as { code?: string }).code === FOREIGN_KEY_VIOLATION) throw new NotFoundError("No such job");
            throw error;
        }

        const row = await queryOne<CardRow>(
            `SELECT ${CARD_COLUMNS}
               FROM user_job_matches m
               JOIN jobs j ON j.id = m.job_id
              WHERE m.user_id = $1 AND m.job_id = $2`,
            [userId, jobId],
        );
        if (!row) throw new NotFoundError("No such job");
        return toCard(row);
    }

    async remove(userId: string, jobId: string): Promise<void> {
        await query(
            `UPDATE user_job_matches
                SET is_bookmarked = false, application_stage = NULL, is_applied = false, stage_changed_at = now()
              WHERE user_id = $1 AND job_id = $2`,
            [userId, jobId],
        );
    }
}

function toCard(row: CardRow): Application {
    return {
        jobId: row.job_id,
        title: row.title,
        company: row.company,
        location: row.location ?? "",
        link: row.apply_url,
        stage: row.application_stage ?? "saved",
        stageChangedAt: row.stage_changed_at ? new Date(row.stage_changed_at).toISOString() : null,
        appliedAt: row.applied_at ? new Date(row.applied_at).toISOString() : null,
    };
}
