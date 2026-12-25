import { defineSkillTool } from "./skill-tool";

export const hrEmailSkill = defineSkillTool({
  name: "hr_email_skill",
  skill: "email-hr",
  title: "HR email method",
  description:
    "Jobak's method for writing an email to HR, a recruiter or a hiring manager. Call it first whenever the user asks for such an email, then follow its instructions with the user's saved CV.",
});
