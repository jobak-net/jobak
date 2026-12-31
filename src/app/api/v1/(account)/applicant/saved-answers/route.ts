import { getApplicantModule } from "@/backend/modules/applicant";
import { savedAnswersSchema } from "@/backend/modules/applicant/validation/saved-answers-schema";
import { withMiddlewares } from "@/backend/shared/http/middlewares/with-middlewares";
import type { SavedAnswer } from "@/shared/contracts/applicant";

/**
 * PUT /api/v1/applicant/saved-answers — the facts the user gives on
 * application forms, as a whole list. Contract: `@/shared/contracts/applicant`.
 */
export const dynamic = "force-dynamic";

export const PUT = withMiddlewares(
  { label: "applicant.saved-answers", auth: "required", rateLimit: "applicant", body: savedAnswersSchema },
  async ({ user, body }): Promise<{ savedAnswers: SavedAnswer[] }> =>
    getApplicantModule().setSavedAnswers.execute(user.id, body.savedAnswers),
);
