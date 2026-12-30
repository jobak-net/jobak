import type { Application, ApplicationStage } from "@/shared/contracts/applications";

import type { ApplicationRepository } from "../domain/application.repository";

/**
 * Moves a job to a stage — `PUT /api/v1/applications/[jobId]`.
 *
 * Sets the stage it's given rather than stepping it, so a repeated request
 * (double click, retry) can't move a card twice.
 */
export class MoveApplicationUseCase {
    constructor(private readonly applications: ApplicationRepository) {}

    execute(userId: string, jobId: string, stage: ApplicationStage): Promise<Application> {
        return this.applications.move(userId, jobId, stage);
    }
}
