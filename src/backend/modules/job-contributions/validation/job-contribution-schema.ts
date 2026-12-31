import { z } from "zod";

import { COUNTRY_CODES } from "@/shared/countries";
import {
    JOB_CONTRIBUTION_MAX_JOBS,
    type ContributedJob,
    type JobContributionRequest,
} from "@/shared/contracts/job-contributions";

/**
 * The body of `POST /api/v1/job-contributions`: one site's results.
 *
 * The jobs' fields come from job sites, so they stay free text, bounded here
 * and always passed to SQL as placeholders. The search title is checked
 * against the catalogue by the use case (it needs the database).
 */

const optionalText = (max: number) => z.string().trim().max(max).nullable();

const httpUrl = z
    .string()
    .max(2048)
    .url()
    .refine((value) => /^https?:\/\//i.test(value), "Must be an http(s) link");

const contributedJobSchema = z.object({
    title: z.string().trim().min(1).max(300),
    company: optionalText(200),
    location: optionalText(300),
    url: httpUrl,
    // As the site wrote it: ISO, or relative ("4 days ago"). Read by the use case.
    postedAt: optionalText(100),
    salary: optionalText(200),
}) satisfies z.ZodType<ContributedJob>;

export const jobContributionSchema = z.object({
    search: z.object({
        title: z.string().trim().min(1).max(200),
        country: z.string().refine((code) => COUNTRY_CODES.includes(code), "Not a country Find jobs elsewhere offers"),
    }),
    site: z.string().regex(/^[a-z0-9-]{1,50}$/),
    jobs: z.array(contributedJobSchema).min(1).max(JOB_CONTRIBUTION_MAX_JOBS),
}) satisfies z.ZodType<JobContributionRequest>;
