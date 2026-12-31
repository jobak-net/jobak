/**
 * The contract of the applicant endpoints: the name, CVs and saved answers a
 * user applies with, asked once and kept for every AI tool. Imports only other shared
 * files (see `src/shared/README.md`).
 *
 *   GET    /api/v1/applicant              → ApplicantResponse
 *   PUT    /api/v1/applicant/name         UpdateApplicantNameRequest → { name }
 *   POST   /api/v1/applicant/cvs          SaveCvRequest → SavedCv
 *   DELETE /api/v1/applicant/cvs/[id]     → { deleted: true }
 *   PUT    /api/v1/applicant/saved-answers  UpdateSavedAnswersRequest → { savedAnswers }
 *
 *   400  { error, code }   a field missing or out of bounds
 *   401  { error, code }   nobody is signed in
 *   404  { error, code }   no such CV (or not the user's), or no preferences yet (name, saved answers)
 *   429  { error, code }   `rate-limited`
 *
 * CVs are stored as text (a file is read in the browser; the server never
 * gets one). The 5 most recently used are kept; saving a text that's already
 * there just moves it to the top.
 */

import { CV_REVIEW_LIMITS, type CvInput, type CvSource } from "./cv-review";

export const APPLICANT_API_PATH = "/api/v1/applicant";
export const APPLICANT_NAME_API_PATH = "/api/v1/applicant/name";
export const APPLICANT_CVS_API_PATH = "/api/v1/applicant/cvs";
export const applicantCvApiPath = (id: string) => `${APPLICANT_CVS_API_PATH}/${encodeURIComponent(id)}`;
export const APPLICANT_SAVED_ANSWERS_API_PATH = "/api/v1/applicant/saved-answers";

export const APPLICANT_LIMITS = {
  name: 120,
  label: 120,
  /** How many CVs are kept per user: the most recently used. */
  savedCvs: 5,
  cvMin: CV_REVIEW_LIMITS.cvMin,
  cvMax: CV_REVIEW_LIMITS.cvMax,
  /** Saved answers per user, and each one's label and answer. */
  savedAnswers: 20,
  savedAnswerLabel: 120,
  savedAnswerText: 500,
} as const;

/** What a new member's saved answers start with: labels to fill in, in this order. */
export const SUGGESTED_ANSWER_LABELS = [
  "Expected salary",
  "Notice period",
  "Work permit",
  "Willing to relocate",
  "Earliest start date",
] as const;

/**
 * A standing fact the member gives on application forms ("Expected salary" →
 * "30,000 EGP a month, negotiable"). Labels are unique, ignoring case and
 * surrounding spaces. One with an empty answer is never stored.
 */
export interface SavedAnswer {
  label: string;
  answer: string;
}

export interface SavedCv {
  id: string;
  /** The file's name, or "Pasted CV". */
  label: string;
  source: CvSource;
  /** A PDF's pages; null for Word and pasted text. */
  pages: number | null;
  text: string;
  /** ISO dates. */
  createdAt: string;
  lastUsedAt: string;
}

export interface ApplicantResponse {
  /** The name the user writes on applications; null until they've given one (use the account's). */
  name: string | null;
  /** Most recently used first. */
  cvs: SavedCv[];
  /** In the member's order; empty until they save some. */
  savedAnswers: SavedAnswer[];
}

export interface UpdateApplicantNameRequest {
  name: string;
}

export interface SaveCvRequest {
  label: string;
  cv: CvInput;
}

/** The whole list, replacing the saved one. Entries with an empty answer are dropped. */
export interface UpdateSavedAnswersRequest {
  savedAnswers: SavedAnswer[];
}
