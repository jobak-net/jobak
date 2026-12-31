import { z } from "zod";

import { getApplicantModule } from "@/backend/modules/applicant";

import { defineTool } from "./tool";

export const listSavedAnswers = defineTool({
  name: "list_saved_answers",
  title: "List saved answers",
  description:
    "The facts the user keeps in Jobak for application forms (expected salary, notice period, work permit and the like), as label and answer, in their order. " +
    "Use them as given; a fact that isn't here is the user's to supply, never a guess.",
  input: z.object({}),
  readOnly: true,
  group: "profile",
  async run(user) {
    return { savedAnswers: await getApplicantModule().savedAnswers.execute(user.id) };
  },
});
