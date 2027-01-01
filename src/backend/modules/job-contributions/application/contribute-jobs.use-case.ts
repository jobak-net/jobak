import { ValidationError } from "@/backend/shared/exceptions";
import type { JobContributionRequest, JobContributionResult } from "@/shared/contracts/job-contributions";

import { keepable, postedDate, workplaceOf } from "../domain/contribution-rules";
import { countryFromLocation } from "../domain/country";
import { cleanLink } from "../domain/link";
import type { JobContributionsRepository, NewMemberJob, TitleCatalogue } from "../domain/job-contributions.repository";

/**
 * One site's results from a member's Find jobs elsewhere search, into the
 * shared pool — `POST /api/v1/job-contributions`.
 *
 * The search title must be a catalogue title (the page only offers those, but
 * a request can be sent without the page). Jobs that don't belong are dropped
 * without failing the request: no company, posted over 30 days ago, or not
 * about the search. Links are stored clean (`cleanLink`); duplicates are left
 * to the repository.
 */
export class ContributeJobsUseCase {
    constructor(
        private readonly pool: JobContributionsRepository,
        private readonly titles: TitleCatalogue,
        private readonly now: () => Date = () => new Date(),
    ) {}

    async execute(userId: string, request: JobContributionRequest): Promise<JobContributionResult> {
        const { search, site, jobs } = request;
        if (!(await this.titles.isTitle(search.title))) {
            throw new ValidationError("The search title isn't in the job title catalogue");
        }

        const now = this.now();
        const kept: NewMemberJob[] = jobs
            .filter((job) => keepable(job, search.title, now))
            .map((job) => ({
                title: job.title,
                company: job.company!.trim(),
                location: job.location || null,
                url: cleanLink(job.url),
                postedAt: postedDate(job.postedAt, now),
                salary: job.salary || null,
                countryCode: countryFromLocation(job.location, search.country),
                jobType: workplaceOf(job, site),
                site,
                contributedBy: userId,
            }));

        const added = kept.length > 0 ? await this.pool.add(kept) : 0;
        return { received: jobs.length, added };
    }
}
