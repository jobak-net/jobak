import "server-only";

import { query, queryOne } from "@/backend/shared/database";
import type { PublicJob, PublicJobCard } from "@/shared/contracts/job-board";
import type { FeedJob } from "@/shared/contracts/jobs-feed";

import type { FeedPosition } from "../domain/feed-cursor";
import type { FeedRecord, JobBoardFilters, JobBoardRepository, Viewer } from "../domain/job-board.repository";
import { MENA_COUNTRIES } from "../domain/mena";

/*
 * Who may be seen at all. These pages used to read through Supabase's anon
 * client, where the "Anyone can read active jobs" policy (009_public_jobs.sql)
 * applied this silently. This connection bypasses row-level security, so the
 * same rule is written out here — drop it and inactive or irrelevant jobs
 * would go public.
 */
const VISIBLE = `j.is_active AND j.is_relevant AND j.public_slug IS NOT NULL`;

/*
 * The filters, as one boolean over `jobs j`. Parameters:
 *   $1 workplace TEXT (null = any)   $2 search pattern TEXT (null = none)
 *   $3 category patterns TEXT[]      $4 region TEXT   $5 MENA country codes TEXT[]
 *
 * A search and a category both narrow (ANDed), rather than one replacing the
 * other. Category is matched against the title, because the columns that
 * should hold it (`tech_stack`, `seniority`) are empty on every active row —
 * see `@/shared/job-categories`.
 *
 * Remote roles stay in on the MENA view: a remote listing open to anywhere is
 * available to someone in Cairo, and `region_id` is null on most of them
 * because the collector had no country to attribute. The region is matched on
 * the FK the collector resolved, not re-derived from the location text.
 */
const MATCHES = `${VISIBLE}
  AND ($1::text IS NULL OR j.job_type = $1)
  AND ($2::text IS NULL OR j.title ILIKE $2 OR j.company ILIKE $2)
  AND (cardinality($3::text[]) = 0 OR j.title ILIKE ANY($3::text[]))
  AND CASE $4::text
        WHEN 'mena' THEN j.job_type = 'remote'
                      OR j.region_id IN (SELECT r.id FROM regions r WHERE r.country_code = ANY($5::text[]))
        WHEN 'remote' THEN j.job_type = 'remote'
        ELSE true
      END`;

/** `$6`: whether the viewer is signed in. Only then are jobs members found (`origin = 'member'`) listed. */
const SHOWN = `($6::boolean OR j.origin = 'collector')`;

const CARD_COLUMNS = `j.public_slug, j.title, j.company, j.location, j.job_type, j.salary_text,
       COALESCE(j.posted_at_source, j.created_at) AS posted_at, j.tech_stack, j.origin`;

interface CardRow {
    public_slug: string;
    title: string;
    company: string;
    location: string | null;
    job_type: string | null;
    salary_text: string | null;
    posted_at: Date | null;
    tech_stack: string[] | null;
    origin: "collector" | "member";
}

interface JobRow extends CardRow {
    description: string | null;
    apply_url: string | null;
    website: string | null;
    linkedin_url: string | null;
    careers_url: string | null;
}

/** A term as an ILIKE "contains" pattern, with its own `%`, `_` and `\` taken literally. */
function contains(term: string): string {
    return `%${term.replace(/[\\%_]/g, "\\$&")}%`;
}

function toCard(row: CardRow): PublicJobCard {
    return {
        slug: row.public_slug,
        title: row.title,
        company: row.company,
        location: row.location ?? "",
        workplace: row.job_type === "remote" || row.job_type === "hybrid" ? row.job_type : "onsite",
        salary: row.salary_text || null,
        postedAt: row.posted_at ? new Date(row.posted_at).toISOString() : null,
        tags: Array.isArray(row.tech_stack) ? row.tech_stack.slice(0, 6) : [],
        foundByMember: row.origin === "member",
    };
}

/**
 * The public board over the app's Postgres connection.
 *
 * Ordered by when *we* collected a job, not by `posted_at_source`: a board
 * that backdates or omits its posting date would otherwise sink to the bottom
 * forever, and "new to Jobak" is what the board claims. The total is an exact
 * count, so the pager agrees with what the next page returns.
 *
 * Signed out, one pass counts both what is shown and what was left out
 * (`hiddenMemberJobs`).
 */
export class PgJobBoardRepository implements JobBoardRepository {
    async list(filters: JobBoardFilters, page: { limit: number; offset: number }, viewer: Viewer) {
        const params = [
            filters.workplace === "all" ? null : filters.workplace,
            filters.search ? contains(filters.search) : null,
            filters.categoryKeywords.map(contains),
            filters.region,
            MENA_COUNTRIES,
            viewer.signedIn,
        ];

        const [rows, count] = await Promise.all([
            query<CardRow>(
                `SELECT ${CARD_COLUMNS}
                   FROM jobs j
                  WHERE ${MATCHES} AND ${SHOWN}
                  ORDER BY j.created_at DESC
                  LIMIT $7 OFFSET $8`,
                [...params, page.limit, page.offset],
            ),
            queryOne<{ total: number; hidden: number }>(
                `SELECT count(*) FILTER (WHERE ${SHOWN})::int AS total,
                        count(*) FILTER (WHERE NOT ${SHOWN})::int AS hidden
                   FROM jobs j
                  WHERE ${MATCHES}`,
                params,
            ),
        ]);

        return { jobs: rows.map(toCard), total: count?.total ?? 0, hiddenMemberJobs: count?.hidden ?? 0 };
    }

    async findBySlug(slug: string): Promise<PublicJob | null> {
        const row = await queryOne<JobRow>(
            `SELECT ${CARD_COLUMNS}, j.description, j.apply_url, c.website, c.linkedin_url, c.careers_url
               FROM jobs j
               LEFT JOIN companies c ON c.id = j.company_id
              WHERE j.public_slug = $1 AND ${VISIBLE}`,
            [slug],
        );
        if (!row) return null;

        return {
            ...toCard(row),
            description: row.description ?? "",
            applyUrl: row.apply_url ?? "",
            companyWebsite: row.website,
            companyLinkedin: row.linkedin_url,
            companyCareers: row.careers_url,
        };
    }

    async feedPage(after: FeedPosition | null, limit: number): Promise<FeedRecord[]> {
        // updated_at goes out as text with microseconds (see feed-cursor.ts);
        // the comparison casts the cursor back, so nothing is rounded.
        const rows = await query<FeedRow>(
            `SELECT j.id, j.title, j.company, j.location, j.job_type, j.description, j.apply_url, j.salary_text,
                    j.posted_at_source, j.tech_stack, j.seniority, j.is_relevant, j.is_active, j.external_id,
                    j.scraped_at,
                    to_char(j.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at,
                    s.name AS source, r.country_code
               FROM jobs j
               LEFT JOIN sources s ON s.id = j.source_id
               LEFT JOIN regions r ON r.id = j.region_id
              WHERE j.origin = 'collector'
                AND ($1::timestamptz IS NULL OR (j.updated_at, j.id) > ($1::timestamptz, $2::uuid))
              ORDER BY j.updated_at, j.id
              LIMIT $3`,
            [after?.updatedAt ?? null, after?.id ?? null, limit],
        );

        return rows.map((row) => ({
            position: { updatedAt: row.updated_at, id: row.id },
            job: {
                title: row.title,
                company: row.company,
                location: row.location,
                jobType: row.job_type,
                description: row.description,
                applyUrl: row.apply_url,
                salaryText: row.salary_text,
                postedAtSource: row.posted_at_source ? new Date(row.posted_at_source).toISOString() : null,
                techStack: row.tech_stack ?? [],
                seniority: row.seniority,
                isRelevant: row.is_relevant ?? true,
                isActive: row.is_active ?? true,
                externalId: row.external_id,
                scrapedAt: row.scraped_at ? new Date(row.scraped_at).toISOString() : null,
                updatedAt: row.updated_at,
                source: row.source,
                countryCode: row.country_code,
            },
        }));
    }
}

interface FeedRow {
    id: string;
    title: string;
    company: string;
    location: string | null;
    job_type: FeedJob["jobType"];
    description: string | null;
    apply_url: string;
    salary_text: string | null;
    posted_at_source: Date | null;
    tech_stack: string[] | null;
    seniority: FeedJob["seniority"];
    is_relevant: boolean | null;
    is_active: boolean | null;
    external_id: string | null;
    scraped_at: Date | null;
    updated_at: string;
    source: string | null;
    country_code: string | null;
}
