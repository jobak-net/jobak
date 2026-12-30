import { defineSkillTool } from "./skill-tool";

export const cvTailorSkill = defineSkillTool({
  name: "cv_tailor_skill",
  skill: "cv-tailor",
  title: "CV tailoring method",
  description:
    "Jobak's method for tailoring the user's CV to one job. Call it first whenever the user asks to tailor or adapt their CV to a job posting, then follow its instructions with the user's saved CV.",
});
