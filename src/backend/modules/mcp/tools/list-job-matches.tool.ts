import { z } from "zod";

import { getJobSearchModule } from "@/backend/modules/job-search";
import { getPreferencesModule } from "@/backend/modules/preferences";
import type { Job } from "@/shared/contracts/jobs";

import { NO_PREFERENCES_NOTE } from "./notes";
import { defineTool } from "./tool";

/** The fields an assistant needs to talk about a job; the description stays in the app. */
export type JobMatch = Pick<
  Job,
  "id" | "title" | "company" | "location" | "workplace" | "type" | "salary" | "score" | "link" | "postedAt" | "bookmarked" | "matchReasons"
>;

function toJobMatch(job: Job): JobMatch {
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location,
    workplace: job.workplace,
    type: job.type,
    salary: job.salary,
    score: job.score,
    link: job.link,
    postedAt: job.postedAt,
    bookmarked: job.bookmarked,
    matchReasons: job.matchReasons,
  };
}

export const listJobMatches = defineTool({
  name: "list_job_matches",
  title: "List job matches",
  description:
    "The user's job matches from Jobak, best match first, ranked against their saved job preferences. " +
    "Use it to find jobs for the user, compare them, or pick ones to bookmark. Each job has an id for bookmark_job.",
  input: z.object({
    limit: z.number().int().min(1).max(50).default(20).describe("How many jobs to return, 1 to 50."),
  }),
  readOnly: true,
  group: "jobs",
  async run(user, { limit }) {
    const jobs = await getJobSearchModule().listUserJobs.execute(user.id);
    if (jobs.length === 0 && !(await getPreferencesModule().get.execute(user.id))) {
      return { jobs: [], note: NO_PREFERENCES_NOTE };
    }
    return { jobs: jobs.slice(0, limit).map(toJobMatch) };
  },
});
