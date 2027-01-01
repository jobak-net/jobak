/**
 * Whether a posting's title is the role a member asked for.
 *
 * Every significant word of the wanted title (longer than 2 letters) has to
 * start a word of the posting's: "Senior Backend Engineer, Payments" is a
 * "backend engineer", "Engineering Manager" isn't, and "iOS" isn't found
 * inside "Studios". Things postings write many ways are folded first:
 *  - "front end", "back end" and "full stack", with or without a space or a
 *    hyphen ("Front-End", "Fullstack");
 *  - the role noun: a "Frontend Developer" is the catalogue's "Frontend
 *    Engineer";
 *  - "mobile": an "iOS Developer" is a "Mobile Engineer (iOS)".
 *
 * The SQL twin is `job_title_matches` (migration 039), used by the scorer and
 * the bell; `tests/support/title-match-cases.ts` holds both to the same cases.
 */
export function titleMatches(jobTitle: string, wanted: string): boolean {
    const target = normalise(wanted);
    if (!target) return false;

    const title = normalise(jobTitle);
    if (title.includes(target)) return true;

    const startsWord = (word: string) => title.startsWith(word) || title.includes(` ${word}`);
    const words = target.split(" ").filter((word) => word.length > 2);
    return words.length > 0 && words.every((word) => (ALIKE[word] ?? [word]).some(startsWord));
}

const ROLE_NOUNS = ["engineer", "developer", "programmer"];

/** Words that name the same thing in a job title. */
const ALIKE: Record<string, readonly string[]> = {
    ...Object.fromEntries(ROLE_NOUNS.map((noun) => [noun, ROLE_NOUNS])),
    mobile: ["mobile", "ios", "android"],
};

function normalise(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
        .replace(/\bfront end\b/g, "frontend")
        .replace(/\bback end\b/g, "backend")
        .replace(/\bfull ?stack\b/g, "fullstack");
}
