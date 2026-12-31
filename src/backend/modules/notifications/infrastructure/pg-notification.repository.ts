import "server-only";

import { query, queryOne } from "@/backend/shared/database";
import type { NewMatchJob } from "@/shared/contracts/notifications";

import type { NotificationRepository, NotificationState } from "../domain/notification.repository";

interface NewJobRow {
    total: number;
    id: string;
    title: string;
    company: string;
    location: string | null;
}

/**
 * `notification_settings` and `new_matching_jobs` (migration 034). Every
 * query is scoped by `user_id`; writes are upserts, since a member has no row
 * until the bell first asks.
 */
export class PgNotificationRepository implements NotificationRepository {
    async state(userId: string): Promise<NotificationState> {
        const row = await queryOne<{ new_matches: boolean; seen_at: Date | null }>(
            "SELECT new_matches, seen_at FROM notification_settings WHERE user_id = $1",
            [userId],
        );
        return { newMatches: row?.new_matches ?? true, seenAt: row?.seen_at ? new Date(row.seen_at) : null };
    }

    async markSeen(userId: string): Promise<Date> {
        const row = await queryOne<{ seen_at: Date }>(
            `INSERT INTO notification_settings (user_id, seen_at, updated_at)
             VALUES ($1, now(), now())
             ON CONFLICT (user_id) DO UPDATE SET seen_at = now(), updated_at = now()
             RETURNING seen_at`,
            [userId],
        );
        return new Date(row!.seen_at);
    }

    async save(userId: string, newMatches: boolean, resetSeen: boolean): Promise<void> {
        await query(
            `INSERT INTO notification_settings (user_id, new_matches, seen_at, updated_at)
             VALUES ($1, $2, CASE WHEN $3::boolean THEN now() END, now())
             ON CONFLICT (user_id) DO UPDATE SET
               new_matches = $2,
               seen_at     = CASE WHEN $3::boolean THEN now() ELSE notification_settings.seen_at END,
               updated_at  = now()`,
            [userId, newMatches, resetSeen],
        );
    }

    async newMatches(userId: string, since: Date, limit: number): Promise<{ count: number; latest: NewMatchJob[] }> {
        const rows = await query<NewJobRow>(
            `SELECT count(*) OVER ()::int AS total, id, title, company, location
               FROM new_matching_jobs($1, $2)
              LIMIT $3`,
            [userId, since, limit],
        );
        return {
            count: rows[0]?.total ?? 0,
            latest: rows.map((row) => ({ id: row.id, title: row.title, company: row.company, location: row.location ?? "" })),
        };
    }
}
