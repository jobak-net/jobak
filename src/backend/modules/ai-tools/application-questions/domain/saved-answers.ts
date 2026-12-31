import type { SavedAnswer } from "@/shared/contracts/applicant";

/**
 * The facts a member keeps in their profile for forms (salary, notice period,
 * work permit…). The applicant module owns them; the composition root
 * implements this port with its `savedAnswers` use case.
 */
export interface SavedAnswersReader {
  forUser(userId: string): Promise<SavedAnswer[]>;
}
