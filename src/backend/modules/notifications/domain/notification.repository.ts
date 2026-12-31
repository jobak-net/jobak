import type { NewMatchJob } from "@/shared/contracts/notifications";

/** A member's notification row: the switch, and when they last opened the bell. */
export interface NotificationState {
    newMatches: boolean;
    seenAt: Date | null;
}

/**
 * Where notification settings are kept and new jobs are counted. A port, so
 * the use cases never name the table and can be exercised without Postgres.
 */
export interface NotificationRepository {
    /** The member's row; `{ newMatches: true, seenAt: null }` when they have none yet. */
    state(userId: string): Promise<NotificationState>;
    /** Sets the last-seen time to now and returns it. */
    markSeen(userId: string): Promise<Date>;
    /** Stores the switch; `resetSeen` also sets the last-seen time to now. */
    save(userId: string, newMatches: boolean, resetSeen: boolean): Promise<void>;
    /** How many matching jobs arrived after `since` and aren't in the member's matches, and the newest `limit` of them. */
    newMatches(userId: string, since: Date, limit: number): Promise<{ count: number; latest: NewMatchJob[] }>;
}
