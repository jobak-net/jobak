/**
 * Every tool the MCP endpoint offers, in the order clients list them.
 *
 * A new tool is one `<name>.tool.ts` file in this folder, added here, with an
 * integration test in `tests/integration/mcp/`. The `mcp-tools` architecture
 * rule fails on a tool file missing from this list.
 */
import { bookmarkJob } from "./bookmark-job.tool";
import { getJobPreferences } from "./get-job-preferences.tool";
import { getSavedCv } from "./get-saved-cv.tool";
import { listJobMatches } from "./list-job-matches.tool";
import { listSavedCvs } from "./list-saved-cvs.tool";

export const JOBAK_TOOLS = [listJobMatches, bookmarkJob, getJobPreferences, listSavedCvs, getSavedCv] as const;
