import type { FetchResult } from "@/frontend/shared/api";
import type { PublicJob } from "@/shared/contracts/job-board";

/**
 * One public job, looked up by slug:
 *
 *  - `found`: show it;
 *  - `gone`: the API answered 404. The job closed, or was taken down, and old
 *    links to it (search results, LinkedIn posts) still come in;
 *  - `members-only`: the API answered 401. A member found this job, and the
 *    visitor isn't signed in;
 *  - `unavailable`: anything else. Not proof the job is gone, so the page
 *    mustn't tell the visitor it closed.
 */
export type JobLookup =
    | { kind: "found"; job: PublicJob }
    | { kind: "gone" }
    | { kind: "members-only" }
    | { kind: "unavailable" };

export function jobLookupFrom(result: FetchResult<PublicJob>): JobLookup {
    if (result.kind === "ok") return { kind: "found", job: result.data };
    if (result.kind === "failed" && result.status === 404) return { kind: "gone" };
    if (result.kind === "unauthorized") return { kind: "members-only" };
    return { kind: "unavailable" };
}
