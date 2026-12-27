import { z } from "zod";

import { getJobSearchModule } from "@/backend/modules/job-search";

import { defineTool } from "./tool";

/**
 * Scores the user's new candidate jobs with their own AI key, as opening the
 * dashboard does. Not read-only: it writes scores. Calling it again with
 * nothing new to score makes no AI call.
 */
export const refreshJobMatches = defineTool({
  name: "refresh_job_matches",
  title: "Refresh job matches",
  description:
    "Scores the user's new job matches against their saved preferences, using the AI key they connected in Jobak. " +
    "Call it before list_job_matches when scores look missing or stale. Answers how many jobs it scored, " +
    "how many it couldn't read, and whether more are waiting (call it again for those).",
  input: z.object({}),
  readOnly: false,
  group: "jobs",
  async run(user) {
    return getJobSearchModule().scoreMatches.execute(user.id);
  },
});
