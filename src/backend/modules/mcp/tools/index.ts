/**
 * Every tool the MCP endpoint offers, in the order clients list them.
 *
 * A new tool is one `<name>.tool.ts` file in this folder, added here, with an
 * integration test in `tests/integration/mcp/`. The `mcp-tools` architecture
 * rule fails on a tool file missing from this list.
 */
import { applicationQuestionsSkill } from "./application-questions-skill.tool";
import { bookmarkJob } from "./bookmark-job.tool";
import { coverLetterSkill } from "./cover-letter-skill.tool";
import { cvReviewSkill } from "./cv-review-skill.tool";
import { cvTailorSkill } from "./cv-tailor-skill.tool";
import { getJobPreferences } from "./get-job-preferences.tool";
import { getSavedCv } from "./get-saved-cv.tool";
import { hrEmailSkill } from "./hr-email-skill.tool";
import { listJobMatches } from "./list-job-matches.tool";
import { listSavedAnswers } from "./list-saved-answers.tool";
import { listSavedCvs } from "./list-saved-cvs.tool";
import { refreshJobMatches } from "./refresh-job-matches.tool";

export const JOBAK_TOOLS = [
  listJobMatches,
  refreshJobMatches,
  bookmarkJob,
  getJobPreferences,
  listSavedCvs,
  getSavedCv,
  listSavedAnswers,
  coverLetterSkill,
  cvReviewSkill,
  cvTailorSkill,
  hrEmailSkill,
  applicationQuestionsSkill,
] as const;
