import type { PublicJob, PublicJobCard, RegionFilter, WorkplaceFilter } from "@/shared/contracts/job-board";
import type { FeedJob } from "@/shared/contracts/jobs-feed";

import type { FeedPosition } from "./feed-cursor";

/** What the board is narrowed by, already resolved (no defaults left to apply). */
export interface JobBoardFilters {
    region: RegionFilter;
    workplace: WorkplaceFilter;
    /** Trimmed and cut to the board's limit; empty means no search. */
    search: string;
    /** Title keywords of the chosen category; empty means every category. */
    categoryKeywords: readonly string[];
}

/** Who is asking: signed in, the pool includes the jobs members found. */
export interface Viewer {
    signedIn: boolean;
}

/**
 * The public job pool. A port, so the use cases never name a table.
 *
 * Only ever the jobs a visitor may see — active, relevant, with a public slug
 * — and never anything per-user. Member jobs (`origin = 'member'`) only for a
 * signed-in viewer; never in the feed.
 */
export interface JobBoardRepository {
    /**
     * One page of cards, newest to Jobak first, how many match in all, and,
     * for a signed-out viewer, how many member jobs match but were left out.
     */
    list(
        filters: JobBoardFilters,
        page: { limit: number; offset: number },
        viewer: Viewer,
    ): Promise<{ jobs: PublicJobCard[]; total: number; hiddenMemberJobs: number }>;

    /** One job by its public slug, member jobs included, or null. Its description is as stored — not yet sanitised. */
    findBySlug(slug: string): Promise<PublicJob | null>;

    /**
     * Up to `limit` jobs changed after `after` (all jobs when null), ordered by
     * (updated_at, id), inactive ones included, member jobs never — the feed's page. Descriptions
     * as stored, not yet sanitised.
     */
    feedPage(after: FeedPosition | null, limit: number): Promise<FeedRecord[]>;
}

/** One feed row: the job as published, and where it sits in the feed's order. */
export interface FeedRecord {
    job: FeedJob;
    position: FeedPosition;
}
