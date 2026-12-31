import { PageHeader } from "@/frontend/shared/ui";
import type { AiSettingsResponse } from "@/shared/contracts/ai-settings";
import type { SavedAnswer, SavedCv } from "@/shared/contracts/applicant";
import type { SkillVersionsResponse } from "@/shared/contracts/skills";

import { ApplicationQuestionsTool } from "../components/application-questions-tool";
import { SkillButton } from "../../shared/components/skill-dialog";

/** /dashboard/application-questions — the page's data comes from `loadApplicationQuestionsPage` (`../api/application-questions.loader.ts`). */
export function ApplicationQuestionsView({
    ai,
    skill,
    savedCvs,
    savedAnswers,
}: {
    ai: AiSettingsResponse | null;
    /** The skill's versions, for "Use in your own AI"; the header button is hidden without them. */
    skill: SkillVersionsResponse | null;
    /** Their saved CVs, most recently used first. */
    savedCvs: SavedCv[];
    /** Their saved answers for forms. */
    savedAnswers: SavedAnswer[];
}) {
    return (
        <>
            <PageHeader
                title="Application questions"
                description="Answers to the extra questions on an application form, from your CV, the job posting and your saved answers, written by your own AI."
                actions={skill ? <SkillButton skill={skill} /> : undefined}
            />
            <ApplicationQuestionsTool ai={ai} savedCvs={savedCvs} savedAnswers={savedAnswers} />
        </>
    );
}
