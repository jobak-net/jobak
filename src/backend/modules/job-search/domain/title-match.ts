/**
 * Whether a posting's title is the role a member asked for.
 *
 * Every significant word of the wanted title has to be in the posting's:
 * "Senior Backend Engineer, Payments" is a "backend engineer", "Engineering
 * Manager" isn't. Two things postings write many ways are folded first, so
 * they don't hide the job:
 *  - "front end", "back end" and "full stack", with or without a space or a
 *    hyphen ("Front-End", "Fullstack");
 *  - the role noun: a "Frontend Developer" is the catalogue's "Frontend
 *    Engineer".
 */
export function titleMatches(jobTitle: string, wanted: string): boolean {
    const target = normalise(wanted);
    if (!target) return false;

    const title = normalise(jobTitle);
    if (title.includes(target)) return true;

    const words = target.split(" ").filter((word) => word.length > 2);
    return words.length > 0 && words.every((word) => (ALIKE[word] ?? [word]).some((alike) => title.includes(alike)));
}

const ROLE_NOUNS = ["engineer", "developer", "programmer"];

/** Words that name the same thing in a job title. */
const ALIKE: Record<string, readonly string[]> = Object.fromEntries(ROLE_NOUNS.map((noun) => [noun, ROLE_NOUNS]));

function normalise(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\bfront end\b/g, "frontend")
        .replace(/\bback end\b/g, "backend")
        .replace(/\bfull ?stack\b/g, "fullstack");
}
