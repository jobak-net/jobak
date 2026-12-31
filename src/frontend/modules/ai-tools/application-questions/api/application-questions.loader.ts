import "server-only";

import { requireDashboardUser } from "@/frontend/modules/dashboard/server";
import { loadAiSettings } from "@/frontend/modules/settings/server";
import { serverFetch } from "@/frontend/shared/api/server";
import type { AiSettingsResponse } from "@/shared/contracts/ai-settings";
import type { SavedAnswer, SavedCv } from "@/shared/contracts/applicant";
import { skillApiPath, type SkillVersionsResponse } from "@/shared/contracts/skills";

import { loadApplicant } from "../../api/applicant.loader";

export interface ApplicationQuestionsPage {
  /** The tool opens once an AI key is saved (or when that couldn't be checked — see `loadAiAccess`). */
  unlocked: boolean;
  /** The user's saved CVs, most recently used first: the answers' source of experience. */
  savedCvs: SavedCv[];
  /** The facts kept for forms (salary, notice period…), in the member's order. */
  savedAnswers: SavedAnswer[];
  /** For the provider popup. Null when unreadable. */
  ai: AiSettingsResponse | null;
  /** The skill's versions, for "Use in your own AI". Null when unreadable: the button isn't shown. */
  skill: SkillVersionsResponse | null;
}

/**
 * What /dashboard/application-questions renders with, read on the server in
 * parallel: the account (the guard), the applicant (saved CVs and answers), AI settings (the lock and
 * the popup's keys) and the skill's versions. A read that fails only leaves
 * its part empty.
 */
export async function loadApplicationQuestionsPage(): Promise<ApplicationQuestionsPage> {
  const [, ai, skill, applicant] = await Promise.all([
    requireDashboardUser(),
    loadAiSettings(),
    serverFetch<SkillVersionsResponse>(skillApiPath("application-questions")),
    loadApplicant(),
  ]);

  return {
    unlocked: ai === null || ai.connected.length > 0,
    savedCvs: applicant?.cvs ?? [],
    savedAnswers: applicant?.savedAnswers ?? [],
    ai,
    skill: skill.kind === "ok" ? skill.data : null,
  };
}
