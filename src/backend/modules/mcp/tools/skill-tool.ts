import { z } from "zod";

import { getAiToolsModule } from "@/backend/modules/ai-tools";
import type { SkillVersionResponse, SkillVersionsResponse } from "@/shared/contracts/skills";

import { defineTool, type JobakTool } from "./tool";

/**
 * The skill tools: each hands the assistant one of Jobak's career skills
 * (jobak-net/career-agent-skills, the same ones as "Use in your own AI"), so
 * the assistant writes with Jobak's method and the user's saved data.
 *
 * Not a tool file itself (no `.tool.ts`): the four `*-skill.tool.ts` files
 * are each one call of `defineSkillTool`.
 */

/** Added to every skill: where the user's CV and preferences come from, and that nothing is saved. */
export const SKILL_TOOL_NOTE =
  "The user's CVs are saved in Jobak: call list_saved_cvs, then get_saved_cv, instead of asking for an upload. " +
  "Ask for a CV only when none is saved or the user wants a different one. " +
  "Their target roles and other preferences come from get_job_preferences. " +
  "Facts they keep for application forms (expected salary, notice period…) come from list_saved_answers. " +
  "The name for applications is the name field of list_saved_cvs; when it is null, use the name on the CV. " +
  "Follow the instructions below and write the result in this conversation: Jobak doesn't save it.";

/** The two skills use cases a skill tool needs (`getAiToolsModule().skills`). */
export interface SkillUseCases {
  list: { execute(skill: string): Promise<SkillVersionsResponse> };
  get: { execute(skill: string, version: string): Promise<SkillVersionResponse> };
}

export interface SkillToolResult {
  skill: string;
  title: string;
  version: string;
  jobak: string;
  instructions: string;
}

/**
 * The skill's latest released version, as written. Both steps go through the
 * use cases, so only versions listed in the skill's manifest are served; a
 * missing skill is their `NotFoundError`.
 */
export async function readSkill(skill: string, skills: SkillUseCases): Promise<SkillToolResult> {
  const { title, latest } = await skills.list.execute(skill);
  const { version, content } = await skills.get.execute(skill, latest);
  return { skill, title, version, jobak: SKILL_TOOL_NOTE, instructions: content };
}

/** A read-only tool, with no input, that returns one skill. */
export function defineSkillTool(spec: { name: string; skill: string; title: string; description: string }): JobakTool {
  return defineTool({
    name: spec.name,
    title: spec.title,
    description: spec.description,
    input: z.object({}),
    readOnly: true,
    group: "writing",
    run: () => readSkill(spec.skill, getAiToolsModule().skills),
  });
}
