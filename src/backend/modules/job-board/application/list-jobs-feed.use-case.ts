import { sanitizeDescription } from "@/backend/shared/html";
import { NotFoundError } from "@/backend/shared/exceptions";
import type { JobsFeedPage, JobsFeedQuery } from "@/shared/contracts/jobs-feed";

import { decodeFeedCursor, encodeFeedCursor } from "../domain/feed-cursor";
import type { JobBoardRepository } from "../domain/job-board.repository";

/**
 * One page of the jobs feed — `GET /api/v1/jobs/feed`. Self-hosted installs
 * pull jobak.net's pool through it into their own database.
 *
 * Off unless `JOBS_FEED_ENABLED` is "true" (404 otherwise): an install
 * publishes its pool only when its owner says so. Read on every call, so the
 * switch needs no restart.
 *
 * `next` is the last row's position whenever the page has rows, so an
 * importer can store where it got to even on a short last page; `hasMore`
 * says whether to ask again now. One extra row is read to know that.
 */
export class ListJobsFeedUseCase {
  constructor(private readonly board: JobBoardRepository) {}

  async execute({ since, limit }: JobsFeedQuery): Promise<JobsFeedPage> {
    if (process.env.JOBS_FEED_ENABLED !== "true") throw new NotFoundError("This install doesn't publish a jobs feed");

    const after = since ? decodeFeedCursor(since) : null;
    const rows = await this.board.feedPage(after, limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);

    return {
      // The scraper writes a safe subset already; this is the boundary, and other installs render it.
      jobs: page.map(({ job }) => ({ ...job, description: job.description === null ? null : sanitizeDescription(job.description) })),
      next: last ? encodeFeedCursor(last.position) : null,
      hasMore: rows.length > limit,
    };
  }
}
