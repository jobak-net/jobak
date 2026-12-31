import { z } from "zod";

import { AI_PROVIDER_IDS } from "@/shared/ai";
import {
  APPLICATION_QUESTIONS_LIMITS as L,
  type ApplicationQuestionsRequest,
} from "@/shared/contracts/application-questions";

import { cvInputSchema } from "../../cv-review/validation/cv-input-schema";

/**
 * The body of `POST /api/v1/ai-tools/application-questions`: the job, the CV
 * and one to fifteen questions, each with an optional word limit. Company and
 * title may be empty; the posting may not, the answers are written for it.
 */
export const applicationQuestionsSchema = z.object({
  provider: z.enum(AI_PROVIDER_IDS),
  job: z.object({
    company: z.string().trim().max(L.company),
    title: z.string().trim().max(L.jobTitle),
    posting: z.string().trim().min(L.postingMin).max(L.postingMax),
  }),
  cv: cvInputSchema,
  questions: z
    .array(
      z.object({
        text: z.string().trim().min(L.questionMin).max(L.questionMax),
        wordLimit: z.number().int().min(L.wordLimitMin).max(L.wordLimitMax).optional(),
      }),
    )
    .min(1)
    .max(L.questions),
}) satisfies z.ZodType<ApplicationQuestionsRequest>;
