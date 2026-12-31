import { APPLICATION_QUESTIONS_LIMITS as L, type FormQuestion } from "@/shared/contracts/application-questions";

/** One question as the form edits it: the word limit is the input's text until it's sent. */
export interface DraftQuestion {
  /** Keys the row, so removing one doesn't shift what the others show. */
  id: string;
  text: string;
  wordLimit: string;
}

let nextId = 0;

/** An empty question with its own id. */
export function newQuestion(): DraftQuestion {
  nextId += 1;
  return { id: `q${nextId}`, text: "", wordLimit: "" };
}

/** The limit as a whole number, or undefined when the field is empty or not one. */
function parseLimit(value: string): number | undefined {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : undefined;
}

/** What the request sends: the filled questions, trimmed, each with its limit when it's a whole number. */
export function toFormQuestions(drafts: DraftQuestion[]): FormQuestion[] {
  return drafts.flatMap((draft) => {
    const text = draft.text.trim();
    if (!text) return [];
    const wordLimit = parseLimit(draft.wordLimit);
    return [wordLimit === undefined ? { text } : { text, wordLimit }];
  });
}

/** What stops the form from being sent, in words for the member; empty when it can go. */
export function questionProblems(drafts: DraftQuestion[]): string[] {
  const filled = drafts.map((draft, i) => ({ draft, n: i + 1 })).filter(({ draft }) => draft.text.trim());
  if (filled.length === 0) return ["Add at least one question."];
  return filled.flatMap(({ draft, n }) => {
    const problems: string[] = [];
    const length = draft.text.trim().length;
    if (length < L.questionMin) problems.push(`Question ${n} is too short.`);
    if (length > L.questionMax) problems.push(`Question ${n} is over ${L.questionMax} characters.`);
    const limit = parseLimit(draft.wordLimit);
    if (limit !== undefined && (limit < L.wordLimitMin || limit > L.wordLimitMax)) {
      problems.push(`Question ${n}'s word limit must be between ${L.wordLimitMin} and ${L.wordLimitMax}.`);
    }
    return problems;
  });
}
