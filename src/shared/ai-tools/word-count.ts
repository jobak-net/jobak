/** A run of text with a letter or a digit, in any script: what a form counts as a word. */
const WORDISH = /[\p{L}\p{N}]/u;

/**
 * How many words a text has, the way an application form counts them: runs
 * separated by whitespace that hold a letter or a digit. Punctuation alone
 * ("—") isn't a word; "React/Next.js," is one. Works for Arabic as for English.
 */
export function countWords(text: string): number {
  return text.split(/\s+/u).filter((token) => WORDISH.test(token)).length;
}
