import { z } from "zod";

import { JOBS_FEED_DEFAULT_LIMIT, JOBS_FEED_MAX_LIMIT, type JobsFeedQuery } from "@/shared/contracts/jobs-feed";

import { decodeFeedCursor } from "../domain/feed-cursor";

/**
 * The query of `GET /api/v1/jobs/feed`. A `since` this feed didn't give out
 * (garbage, tampered with) is a 400, never a query.
 */
export const jobsFeedQuerySchema = z.object({
  since: z
    .string()
    .max(500)
    .refine((cursor) => decodeFeedCursor(cursor) !== null, { message: "Not a cursor from this feed" })
    .optional(),
  limit: z.coerce.number().int().min(1).max(JOBS_FEED_MAX_LIMIT).default(JOBS_FEED_DEFAULT_LIMIT),
}) satisfies z.ZodType<JobsFeedQuery>;
