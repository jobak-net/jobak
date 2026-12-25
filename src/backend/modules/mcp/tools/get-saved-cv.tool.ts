import { z } from "zod";

import { getApplicantModule } from "@/backend/modules/applicant";
import { NotFoundError } from "@/backend/shared/exceptions";

import { defineTool } from "./tool";

export const getSavedCv = defineTool({
  name: "get_saved_cv",
  title: "Read a saved CV",
  description:
    "The full text of one of the user's saved CVs. Use an id from list_saved_cvs, " +
    "for example to tailor a CV or write a cover letter for a job.",
  input: z.object({
    id: z.uuid().describe("The CV's id, from list_saved_cvs."),
  }),
  readOnly: true,
  group: "profile",
  async run(user, { id }) {
    // Only the caller's own CVs are looked in: another user's id is simply not there.
    const cv = (await getApplicantModule().get.execute(user.id)).cvs.find((saved) => saved.id === id);
    if (!cv) throw new NotFoundError("No saved CV with that id");
    return cv;
  },
});
