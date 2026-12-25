import { defineSkillTool } from "./skill-tool";

export const coverLetterSkill = defineSkillTool({
  name: "cover_letter_skill",
  skill: "cover-letter",
  title: "Cover letter method",
  description:
    "Jobak's method for writing a cover letter for the user. Call it first whenever the user asks for a cover letter, then follow its instructions with the user's saved CV.",
});
