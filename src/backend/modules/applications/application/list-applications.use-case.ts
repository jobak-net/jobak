import type { Application } from "@/shared/contracts/applications";

import type { ApplicationRepository } from "../domain/application.repository";

/** The member's board — `GET /api/v1/applications`. */
export class ListApplicationsUseCase {
    constructor(private readonly applications: ApplicationRepository) {}

    execute(userId: string): Promise<Application[]> {
        return this.applications.list(userId);
    }
}
