import { JOB_CONTRIBUTION_MAX_JOBS, type JobContributionRequest } from "@/shared/contracts/job-contributions";

import type { CollectedJob, SearchInput } from "../types/catalogue";

/**
 * One site's finished results as a contribution to the shared pool
 * (`POST /api/v1/job-contributions`), or null when it found nothing.
 *
 * Only the search's title and country go with them: the city stays with
 * Apify, and the site is said once, not on every job.
 */
export function contributionFor(search: SearchInput, site: string, jobs: readonly CollectedJob[]): JobContributionRequest | null {
    if (jobs.length === 0) return null;
    return {
        search: { title: search.title, country: search.country },
        site,
        jobs: jobs.slice(0, JOB_CONTRIBUTION_MAX_JOBS).map(({ title, company, location, url, postedAt, salary }) => ({
            title,
            company,
            location,
            url,
            postedAt,
            salary,
        })),
    };
}
