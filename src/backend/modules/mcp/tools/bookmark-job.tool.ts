import { z } from "zod";

import { getJobSearchModule } from "@/backend/modules/job-search";

import { defineTool } from "./tool";

export const bookmarkJob = defineTool({
  name: "bookmark_job",
  title: "Bookmark a job",
  description:
    "Saves a job to the user's bookmarks in Jobak, or removes it. Use a job id from list_job_matches.",
  input: z.object({
    jobId: z.uuid().describe("The job's id, from list_job_matches."),
    bookmarked: z.boolean().describe("true to bookmark the job, false to remove the bookmark."),
  }),
  readOnly: false,
  group: "jobs",
  idempotent: true,
  run: (user, { jobId, bookmarked }) => getJobSearchModule().setBookmark.execute(user.id, jobId, bookmarked),
});
