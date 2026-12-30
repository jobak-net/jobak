import "server-only";

import { ListApplicationsUseCase } from "./application/list-applications.use-case";
import { MoveApplicationUseCase } from "./application/move-application.use-case";
import { RemoveApplicationUseCase } from "./application/remove-application.use-case";
import { PgApplicationRepository } from "./infrastructure/pg-application.repository";

/**
 * The applications module's composition root. Cached per process, versioned
 * so a running dev server rebuilds it when its shape changes.
 */
export interface ApplicationsModule {
    /** The member's board — `GET /api/v1/applications`. */
    list: ListApplicationsUseCase;
    /** Moves a job to a stage — `PUT /api/v1/applications/[jobId]`. */
    move: MoveApplicationUseCase;
    /** Takes a job off the board — `DELETE /api/v1/applications/[jobId]`. */
    remove: RemoveApplicationUseCase;
}

const VERSION = 1;

const globalForApplications = globalThis as unknown as {
    applicationsModule?: ApplicationsModule;
    applicationsModuleVersion?: number;
};

export function getApplicationsModule(): ApplicationsModule {
    if (!globalForApplications.applicationsModule || globalForApplications.applicationsModuleVersion !== VERSION) {
        const repository = new PgApplicationRepository();
        globalForApplications.applicationsModule = {
            list: new ListApplicationsUseCase(repository),
            move: new MoveApplicationUseCase(repository),
            remove: new RemoveApplicationUseCase(repository),
        };
        globalForApplications.applicationsModuleVersion = VERSION;
    }
    return globalForApplications.applicationsModule;
}
