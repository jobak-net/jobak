/**
 * The AI tools, one slice each (`<tool>/api`, `components`, `hooks`, `lib`,
 * `views`), with what they share in `shared/` (the lock, the provider popup,
 * the tool layout). Each page is locked behind `AiToolGate` until the user
 * saves an AI key (`loadAiAccess` and each tool's page loader in `./server`).
 *
 * Live: cover letter (docs/technical/features/cover-letter.md), CV review
 * (docs/technical/features/cv-review.md), CV tailoring (docs/technical/features/cv-tailor.md),
 * email to HR (docs/technical/features/hr-email.md), application questions
 * (docs/technical/features/application-questions.md).
 * Still a preview on sample data: interview prep.
 */
export { AiToolGate } from "./shared/components/ai-tool-gate";
export { ApplicationQuestionsView } from "./application-questions/views/application-questions-view";
export { CoverLetterView } from "./cover-letter/views/cover-letter-view";
export { CvReviewView } from "./cv-review/views/cv-review-view";
export { CvTailorView } from "./cv-tailor/views/cv-tailor-view";
export { HrEmailView } from "./hr-email/views/hr-email-view";
export { InterviewPrepView } from "./interview-prep/views/interview-prep-view";
export { LiveKitSettingsPanel } from "./interview-prep/components/livekit-settings-panel";
export { SteelSettingsPanel } from "./shared/components/steel-settings-panel";
export { useLiveKitSettings } from "./interview-prep/hooks/use-livekit-settings";
