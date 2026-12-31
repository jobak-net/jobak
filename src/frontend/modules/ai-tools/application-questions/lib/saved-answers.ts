import { APPLICANT_LIMITS, SUGGESTED_ANSWER_LABELS, type SavedAnswer } from "@/shared/contracts/applicant";

/**
 * The saved answers as the page edits them: what the member saved, then the
 * suggested labels they haven't, empty. Only answered entries are sent
 * (`toSave`); the server keeps at most `APPLICANT_LIMITS.savedAnswers`.
 */

const sameLabel = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Saved first, then each suggested label not already saved (ignoring case), with an empty answer. */
export function withSuggestions(saved: SavedAnswer[]): SavedAnswer[] {
  const missing = SUGGESTED_ANSWER_LABELS.filter((label) => !saved.some((s) => sameLabel(s.label, label)));
  return [...saved, ...missing.map((label) => ({ label, answer: "" }))];
}

/**
 * The list with `answer` kept under `label`: the same label (ignoring case and
 * surrounding spaces) gets the new answer, a new one is added at the end. Null
 * when that would make more answered entries than the server keeps.
 */
export function keepAnswer(list: SavedAnswer[], label: string, answer: string): SavedAnswer[] | null {
  const cut = label.trim().slice(0, APPLICANT_LIMITS.savedAnswerLabel);
  const text = answer.slice(0, APPLICANT_LIMITS.savedAnswerText);
  const at = list.findIndex((entry) => sameLabel(entry.label, cut));
  const next = at === -1 ? [...list, { label: cut, answer: text }] : list.map((entry, i) => (i === at ? { ...entry, answer: text } : entry));
  return next.filter((entry) => entry.answer.trim()).length > APPLICANT_LIMITS.savedAnswers ? null : next;
}

/** What `PUT /api/v1/applicant/saved-answers` gets: trimmed, blank answers left out. */
export function toSave(list: SavedAnswer[]): SavedAnswer[] {
  return list
    .map((entry) => ({ label: entry.label.trim(), answer: entry.answer.trim() }))
    .filter((entry) => entry.label && entry.answer);
}
