import type { ApplicationRemoval } from "@/shared/contracts/applications";

import type { ApplicationRepository } from "../domain/application.repository";

/** Takes a job off the board: no stage, no bookmark — `DELETE /api/v1/applications/[jobId]`. */
export class RemoveApplicationUseCase {
    constructor(private readonly applications: ApplicationRepository) {}

    async execute(userId: string, jobId: string): Promise<ApplicationRemoval> {
        await this.applications.remove(userId, jobId);
        return { removed: true };
    }
}
