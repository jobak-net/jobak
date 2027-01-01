/**
 * What "this posting is the role the member asked for" means, as cases. The
 * dashboard's TypeScript rule (`job-search/domain/title-match.ts`) and the SQL
 * one (`job_title_matches`, migration 039) are both held to every case: the
 * unit test checks the first, `tests/integration/database/title-match.test.ts`
 * checks the second against the first.
 */
export interface TitleMatchRule {
    rule: string;
    /** [posting's title, wanted title, whether it matches] */
    cases: ReadonlyArray<readonly [string, string, boolean]>;
}

export const TITLE_MATCH_CASES: readonly TitleMatchRule[] = [
    {
        rule: "a posting whose title holds every word of the wanted title matches",
        cases: [
            ["Frontend Engineer", "Frontend Engineer", true],
            ["Senior Backend Engineer, Payments", "Backend Engineer", true],
            ["Mobile Engineer (iOS)", "Mobile Engineer (iOS)", true],
            ["Lead Software Engineering Manager", "Software Engineer", true],
        ],
    },
    {
        rule: "developer and engineer name the same role",
        cases: [
            ["Frontend Developer", "Frontend Engineer", true],
            ["Senior Backend Developer", "Backend Engineer", true],
            ["React Native Developer", "React Native Engineer", true],
            ["Software Engineer", "Software Developer", true],
        ],
    },
    {
        rule: "front end, back end and full stack match however they are written",
        cases: [
            ["Front-End Engineer", "Frontend Engineer", true],
            ["Front End Developer | Remote", "Frontend Engineer", true],
            ["Back-end Developer", "Backend Engineer", true],
            ["Full-Stack Developer", "Full Stack Engineer", true],
            ["Middle Fullstack developer", "Full Stack Engineer", true],
            ["Full Stack (Python & React) Developer", "Full Stack Engineer", true],
        ],
    },
    {
        rule: "an iOS or Android posting is a mobile one, for its own platform",
        cases: [
            ["iOS Developer", "Mobile Engineer (iOS)", true],
            ["Senior Android Engineer", "Mobile Engineer (Android)", true],
            ["Android Developer (Kotlin)", "Mobile Engineer (Android)", true],
            ["iOS Developer", "Mobile Engineer (Android)", false],
            ["Android Developer", "Mobile Engineer (iOS)", false],
        ],
    },
    {
        rule: "words match from the start of a word, not inside one",
        cases: [
            ["Studios Software Engineer", "Mobile Engineer (iOS)", false],
            ["Bioscience Developer", "Mobile Engineer (iOS)", false],
        ],
    },
    {
        rule: "a different role does not match",
        cases: [
            ["Engineering Manager", "Backend Engineer", false],
            ["Frontend Developer", "Backend Engineer", false],
            ["Product Designer", "Frontend Engineer", false],
            ["PHP (Laravel) developer", "Full Stack Engineer", false],
            ["Engineer", "Backend Engineer", false],
            ["Frontend Engineer", "", false],
        ],
    },
];
