import { getAiToolsModule } from "@/backend/modules/ai-tools";
import { applicationQuestionsSchema } from "@/backend/modules/ai-tools/application-questions/validation/application-questions-schema";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { ApplicationQuestionsResponse } from "@/shared/contracts/application-questions";

/**
 * /api/v1/ai-tools/application-questions — a form's extra questions, answered
 * by the user's own AI from their CV, the posting and their saved answers.
 * Contract: `@/shared/contracts/application-questions`. Guide: docs/technical/features/application-questions.md.
 */
export const dynamic = "force-dynamic";
/** A reasoning model can take a while; the AI client's own timeout is 90s. */
export const maxDuration = 120;

export const POST = withMiddlewares(
  {
    label: "ai-tools.application-questions",
    auth: "required",
    rateLimit: "ai-tools.application-questions",
    body: applicationQuestionsSchema,
  },
  async ({ user, body }): Promise<ApplicationQuestionsResponse> => getAiToolsModule().applicationQuestions.execute(user, body),
);
