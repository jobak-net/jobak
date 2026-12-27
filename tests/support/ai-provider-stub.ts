/**
 * A stand-in for Groq's chat completions endpoint, so tests that score jobs
 * make no network calls and spend nothing.
 *
 * It replaces `globalThis.fetch` for that one URL; any other URL goes to the
 * real `fetch` (pattern: github-skills.ts). The provider client calls the
 * global `fetch` on each request, so the stub takes effect immediately.
 *
 * `reply` gets the parsed request body and returns the model's text, or
 * `{ status }` to answer with an HTTP error.
 */
const URL = "https://api.groq.com/openai/v1/chat/completions";

export type StubReply = (requestBody: { messages: { role: string; content: string }[] }) => string | { status: number };

export function startGroqStub(reply: StubReply): { stop(): void; calls(): number } {
    const realFetch = globalThis.fetch;
    let count = 0;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        if (url !== URL) return realFetch(input, init);
        count += 1;
        const body = JSON.parse(String(init?.body ?? "{}"));
        const answer = reply(body);
        if (typeof answer !== "string") {
            return new Response(JSON.stringify({ error: { message: "stubbed failure" } }), { status: answer.status });
        }
        return new Response(
            JSON.stringify({
                choices: [{ message: { content: answer }, finish_reason: "stop" }],
                model: "stub",
                usage: { prompt_tokens: 1, completion_tokens: 1 },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
        );
    }) as typeof fetch;

    return {
        stop() {
            globalThis.fetch = realFetch;
        },
        calls: () => count,
    };
}

/** A reply scoring every job the prompt lists at `score`. */
export function scoreEveryJob(score: number): StubReply {
    return ({ messages }) => {
        const prompt = messages.at(-1)?.content ?? "";
        const start = prompt.indexOf("JOBS (JSON):\n") + "JOBS (JSON):\n".length;
        const jobs = JSON.parse(prompt.slice(start, prompt.indexOf("\n\n", start))) as { i: number }[];
        return JSON.stringify({
            results: jobs.map(({ i }) => ({ i, score, tech_stack: ["TypeScript"], seniority: "mid", is_relevant: true, match_reason: "Good fit." })),
        });
    };
}
