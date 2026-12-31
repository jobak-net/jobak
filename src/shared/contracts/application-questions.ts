/**
 * The contract of `POST /api/v1/ai-tools/application-questions`: answers to an
 * application form's extra questions for one job, written by the user's own
 * AI from their CV, the posting and their saved answers. Imports only other
 * shared files (see `src/shared/README.md`).
 *
 *   body  ApplicationQuestionsRequest (JSON)
 *   200   ApplicationQuestionsResponse
 *   400   { error, code }   a field missing or out of bounds, or not a provider
 *   401   { error, code }   nobody is signed in
 *   409   { error, code }   `ai-not-connected`: no saved key for that provider
 *   422   { error, code }   `ai-key-rejected`: the provider refused the saved key
 *   429   { error, code }   `rate-limited` (ours) or `ai-provider-limited` (theirs)
 *   503   { error, code }   the provider failed, timed out, or sent no usable answers
 *
 * The member's saved answers (`SavedAnswer`, applicant contract) are read on
 * the server, never sent by the browser. A question that neither the CV, the
 * saved answers nor the posting answers comes back `needs-you`, never guessed.
 * Built on the application questions skill (jobak-net/career-agent-skills,
 * `application-questions/`).
 */

import type { AiProviderId } from "@/shared/ai";
import type { PostingFinding } from "@/shared/ai-tools";

import type { CvInput } from "./cv-review";

export const APPLICATION_QUESTIONS_API_PATH = "/api/v1/ai-tools/application-questions";

/** Field bounds, shared so the form and the API agree. */
export const APPLICATION_QUESTIONS_LIMITS = {
  company: 120,
  jobTitle: 160,
  /** As the cover letter's posting. */
  postingMin: 80,
  postingMax: 12_000,
  questions: 15,
  questionMin: 3,
  questionMax: 500,
  wordLimitMin: 10,
  wordLimitMax: 500,
} as const;

/** Where an answer came from. */
export const ANSWER_BASES = ["cv", "saved", "posting"] as const;
export type AnswerBasis = (typeof ANSWER_BASES)[number];

/** One question as the form asks it, with the form's word limit when it has one. */
export interface FormQuestion {
  text: string;
  wordLimit?: number;
}

export interface ApplicationQuestionsRequest {
  /** Which saved key writes the answers. */
  provider: AiProviderId;
  /** Company and title may be "": the posting usually names them. Scanned for planted text before a model sees it. */
  job: { company: string; title: string; posting: string };
  cv: CvInput;
  /** In the form's order. */
  questions: FormQuestion[];
}

export type QuestionAnswer =
  | {
      status: "answered";
      text: string;
      /** `countWords(text)`. */
      words: number;
      /** True when the question has a limit and the answer goes past it. */
      overLimit: boolean;
      basis: AnswerBasis[];
    }
  | {
      status: "needs-you";
      /** What's missing, for the member ("Not in your CV or saved answers."). */
      reason: string;
    };

export interface ApplicationQuestionsResponse {
  /** One per question, in the request's order. */
  answers: QuestionAnswer[];
  provider: AiProviderId;
  model: string;
  /** Phrasing that reads as generated (`findAiTells`), for the member to reword. */
  styleFlags: string[];
  /** What the posting hid for AI tools. Empty when clean. */
  postingFindings: PostingFinding[];
  /** Planted words that still made it into an answer. Should be empty; checked anyway. */
  plantedWordsInAnswers: string[];
  /** Skill-like terms the answers state that the CV and saved answers never mention. */
  unsupportedSkills: string[];
}
