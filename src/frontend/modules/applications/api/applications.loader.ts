import "server-only";

import { serverFetch } from "@/frontend/shared/api/server";
import { APPLICATIONS_API_PATH, type Application } from "@/shared/contracts/applications";

/**
 * The member's applications for the dashboard pages: `GET /api/v1/applications`.
 *
 * A failed read is an empty board rather than a broken page, like `loadJobs`
 * (`serverFetch` logs the failure).
 */
export async function loadApplications(): Promise<Application[]> {
    const result = await serverFetch<Application[]>(APPLICATIONS_API_PATH);
    return result.kind === "ok" ? result.data : [];
}
