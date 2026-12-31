import { z } from "zod";

import { APPLICANT_LIMITS as L, type UpdateSavedAnswersRequest } from "@/shared/contracts/applicant";

/** A label as compared for duplicates: case and surrounding spaces don't count. */
const labelKey = (label: string) => label.trim().toLowerCase();

/**
 * The body of `PUT /api/v1/applicant/saved-answers`: the whole list. An empty
 * answer is accepted (the use case drops it); two entries with one label aren't.
 */
export const savedAnswersSchema = z.object({
  savedAnswers: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(L.savedAnswerLabel),
        answer: z.string().trim().max(L.savedAnswerText),
      }),
    )
    .max(L.savedAnswers)
    .superRefine((answers, ctx) => {
      const seen = new Set<string>();
      answers.forEach(({ label }, index) => {
        const key = labelKey(label);
        if (seen.has(key)) ctx.addIssue({ code: "custom", path: [index, "label"], message: `"${label}" is already in your saved answers.` });
        seen.add(key);
      });
    }),
}) satisfies z.ZodType<UpdateSavedAnswersRequest>;
