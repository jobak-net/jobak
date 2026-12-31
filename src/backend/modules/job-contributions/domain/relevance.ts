/**
 * Whether a job a member found is about what they searched for: its title
 * shares at least one meaningful word with the search title. Loose on
 * purpose ("Full Stack Developer" keeps "Software Developer"); it only stops
 * a board's padding ("Data Scientist" on a full-stack search) reaching the pool.
 */

/** Words that say how senior, not what the job is. */
const SENIORITY = new Set([
    "senior", "junior", "lead", "principal", "staff", "head", "chief", "intern", "internship", "trainee",
    "mid", "level", "entry", "associate", "graduate",
]);

/** Spellings of one idea, joined before splitting into words. */
const SPELLINGS: [RegExp, string][] = [
    [/\bfull[\s-]?stack\b/g, "fullstack"],
    [/\bfront[\s-]?end\b/g, "frontend"],
    [/\bback[\s-]?end\b/g, "backend"],
];

/** A title's meaningful words: lower-cased, spellings joined, seniority and short words left out. */
export function titleWords(title: string): Set<string> {
    let text = title.toLowerCase();
    for (const [pattern, word] of SPELLINGS) text = text.replace(pattern, word);
    const words = text.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 3 && !SENIORITY.has(word));
    return new Set(words);
}

export function sharesTitleWord(searchTitle: string, jobTitle: string): boolean {
    const wanted = titleWords(searchTitle);
    for (const word of titleWords(jobTitle)) if (wanted.has(word)) return true;
    return false;
}
