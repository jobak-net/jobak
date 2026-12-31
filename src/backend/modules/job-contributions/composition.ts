import "server-only";

import { getJobCatalogueModule } from "@/backend/modules/job-catalogue";

import { ContributeJobsUseCase } from "./application/contribute-jobs.use-case";
import type { TitleCatalogue } from "./domain/job-contributions.repository";
import { PgJobContributionsRepository } from "./infrastructure/pg-job-contributions.repository";

/**
 * The job contributions module's composition root: members' search results
 * into the shared pool. Cached per process, versioned so a running dev
 * server rebuilds it when its shape changes.
 */
export interface JobContributionsModule {
    /** One site's results into the pool — `POST /api/v1/job-contributions`. */
    contribute: ContributeJobsUseCase;
}

const VERSION = 1;

const globalForContributions = globalThis as unknown as {
    jobContributionsModule?: JobContributionsModule;
    jobContributionsModuleVersion?: number;
};

export function getJobContributionsModule(): JobContributionsModule {
    if (!globalForContributions.jobContributionsModule || globalForContributions.jobContributionsModuleVersion !== VERSION) {
        // The catalogue module answers the TitleCatalogue port.
        const catalogue = getJobCatalogueModule();
        const titles: TitleCatalogue = {
            isTitle: async (title) => (await catalogue.resolve.execute([title])).ok,
        };
        globalForContributions.jobContributionsModule = {
            contribute: new ContributeJobsUseCase(new PgJobContributionsRepository(), titles),
        };
        globalForContributions.jobContributionsModuleVersion = VERSION;
    }
    return globalForContributions.jobContributionsModule;
}
