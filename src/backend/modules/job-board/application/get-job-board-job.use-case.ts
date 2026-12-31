import { sanitizeDescription } from "@/backend/shared/html";
import { NotFoundError, UnauthorizedError } from "@/backend/shared/exceptions";
import type { PublicJob } from "@/shared/contracts/job-board";

import type { JobBoardRepository, Viewer } from "../domain/job-board.repository";

/**
 * One public job — `GET /api/v1/job-board/[slug]`. 404 when there's no
 * public job with that slug; 401 for a job a member found, asked for signed
 * out (the page then sends the visitor to sign in and back).
 *
 * The description is sanitised here, at the boundary, even though the scraper
 * already writes a safe subset: this is rendered to anonymous visitors, and
 * the n8n collectors also write `jobs.description`.
 */
export class GetJobBoardJobUseCase {
  constructor(private readonly board: JobBoardRepository) {}

  async execute(slug: string, viewer: Viewer): Promise<PublicJob> {
    const job = await this.board.findBySlug(slug);
    if (!job) throw new NotFoundError("No public job with that slug");
    if (job.foundByMember && !viewer.signedIn) throw new UnauthorizedError("Members only: sign in to see this job");
    return { ...job, description: sanitizeDescription(job.description) };
  }
}
