import { defineSkillTool } from "./skill-tool";

export const applicationQuestionsSkill = defineSkillTool({
  name: "application_questions_skill",
  skill: "application-questions",
  title: "Application questions method",
  description:
    "Jobak's method for answering the extra questions on a job application form. Call it first whenever the user asks for such answers, then follow its instructions with the user's saved CV and saved answers.",
});
