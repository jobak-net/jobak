import { z } from "zod";

import { getPreferencesModule } from "@/backend/modules/preferences";

import { NO_PREFERENCES_NOTE } from "./notes";
import { defineTool } from "./tool";

export const getJobPreferences = defineTool({
  name: "get_job_preferences",
  title: "Get job preferences",
  description:
    "The job preferences the user saved in Jobak: job titles, locations, work modes, job types, seniority and more. " +
    "Use it to understand what the user is looking for.",
  input: z.object({}),
  readOnly: true,
  group: "profile",
  async run(user) {
    const preferences = await getPreferencesModule().get.execute(user.id);
    return preferences ? { preferences } : { preferences: null, note: NO_PREFERENCES_NOTE };
  },
});
