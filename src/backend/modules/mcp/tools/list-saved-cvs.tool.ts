import { z } from "zod";

import { getApplicantModule } from "@/backend/modules/applicant";

import { defineTool } from "./tool";

export const listSavedCvs = defineTool({
  name: "list_saved_cvs",
  title: "List saved CVs",
  description:
    "The name the user writes on applications and the CVs they saved in Jobak, most recently used first, without their text. " +
    "Use get_saved_cv with an id to read one.",
  input: z.object({}),
  readOnly: true,
  group: "profile",
  async run(user) {
    const { name, cvs } = await getApplicantModule().get.execute(user.id);
    // Everything but the text, which can be long: get_saved_cv reads one.
    return {
      name,
      cvs: cvs.map(({ id, label, source, pages, createdAt, lastUsedAt }) => ({ id, label, source, pages, createdAt, lastUsedAt })),
    };
  },
});
