/** One job ready for the pool: checked, kept, its country worked out. */
export interface NewMemberJob {
    title: string;
    company: string;
    location: string | null;
    url: string;
    postedAt: Date | null;
    salary: string | null;
    /** The search's country when the location names it, else null. */
    countryCode: string | null;
    jobType: "remote" | null;
    /** The job site's id; matched to `sources.name` when that row exists. */
    site: string;
    contributedBy: string;
}

/** Writes member jobs into the pool. A port, so the use case never names a table. */
export interface JobContributionsRepository {
    /**
     * Inserts the jobs that aren't already in the pool and answers how many
     * went in as new. Never changes a collected job. A job already open in
     * the same country under another link (same title and company) is
     * skipped; a member job seen again is kept alive.
     */
    add(jobs: NewMemberJob[]): Promise<number>;
}

/** The job title catalogue, as this module needs it. */
export interface TitleCatalogue {
    isTitle(title: string): Promise<boolean>;
}
