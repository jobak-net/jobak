import { defineSkillTool } from "./skill-tool";

export const cvReviewSkill = defineSkillTool({
  name: "cv_review_skill",
  skill: "cv-review",
  title: "CV review method",
  description:
    "Jobak's method for reviewing and improving the user's CV. Call it first whenever the user asks for a CV review, feedback on their CV or a better CV, then follow its instructions with the user's saved CV.",
});
