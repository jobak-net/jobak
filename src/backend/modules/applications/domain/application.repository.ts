import type { Application, ApplicationStage } from "@/shared/contracts/applications";

/**
 * Where a member's applications are kept. A port, so the use cases never name
 * the table and can be exercised without Postgres.
 */
export interface ApplicationRepository {
    /** The member's cards: every bookmarked job and every job with a stage, most recently moved first. */
    list(userId: string): Promise<Application[]>;
    /** Puts a job at `stage` and returns its card. Throws `NotFoundError` when there is no such job. */
    move(userId: string, jobId: string, stage: ApplicationStage): Promise<Application>;
    /** Clears the job's stage and bookmark. Nothing to clear is not an error. */
    remove(userId: string, jobId: string): Promise<void>;
}
