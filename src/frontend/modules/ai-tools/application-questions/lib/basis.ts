import type { AnswerBasis } from "@/shared/contracts/application-questions";

const BASIS_LABEL: Record<AnswerBasis, string> = { cv: "your CV", saved: "your saved answers", posting: "the posting" };

/** "Drawn from your CV and the posting.", or null when the AI didn't say where an answer came from. */
export function drawnFrom(basis: AnswerBasis[]): string | null {
  const names = basis.map((b) => BASIS_LABEL[b]);
  if (names.length === 0) return null;
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
  return `Drawn from ${list}.`;
}
