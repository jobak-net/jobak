/**
 * A stand-in for the skills repository on GitHub (jobak-net/career-agent-skills),
 * so tests that read skills make no network calls.
 *
 * It replaces `globalThis.fetch` for that repository's raw files only; any
 * other URL goes to the real `fetch`. That works because the skills
 * repository (`GitHubSkillRepository`) calls the global `fetch` lazily, on
 * each read.
 *
 *   - a listed skill: a valid `skill.json` and `versions/<latest>/SKILL.md`;
 *   - `"missing"`: 404, as GitHub answers for a file it doesn't have;
 *   - `"down"`: 500.
 */
const BASE = "https://raw.githubusercontent.com/jobak-net/career-agent-skills/main/";

export type StubSkill = { title: string; latest: string; content: string } | "missing" | "down";

export function startGitHubSkillsStub(skills: Record<string, StubSkill>): { stop(): void } {
    const realFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        if (!url.startsWith(BASE)) return realFetch(input, init);

        const [name, ...rest] = url.slice(BASE.length).split("/");
        const skill = skills[name ?? ""];
        if (skill === undefined || skill === "missing") return new Response("404: Not Found", { status: 404 });
        if (skill === "down") return new Response("upstream error", { status: 500 });

        const path = rest.join("/");
        if (path === "skill.json") {
            const manifest = {
                name,
                title: skill.title,
                description: `${skill.title} skill`,
                latest: skill.latest,
                versions: [{ version: skill.latest, date: "2026-11-22", notes: "First version." }],
            };
            return new Response(JSON.stringify(manifest), { status: 200 });
        }
        if (path === `versions/${skill.latest}/SKILL.md`) return new Response(skill.content, { status: 200 });
        return new Response("404: Not Found", { status: 404 });
    }) as typeof fetch;

    return {
        stop() {
            globalThis.fetch = realFetch;
        },
    };
}
