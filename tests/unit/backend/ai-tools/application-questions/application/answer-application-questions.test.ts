import assert from "node:assert/strict";
import { test } from "node:test";

import type { AiClient, AiCompletion, AiCompletionRequest } from "@/backend/modules/integrations";
import { ServiceUnavailableError } from "@/backend/shared/exceptions";
import type { SavedAnswer } from "@/shared/contracts/applicant";
import type { ApplicationQuestionsRequest } from "@/shared/contracts/application-questions";

import { AnswerApplicationQuestionsUseCase } from "@/backend/modules/ai-tools/application-questions/application/answer-application-questions.use-case";

const POSTING = "We are hiring a frontend engineer to build our React dashboard for logistics teams in Cairo.";
const request: ApplicationQuestionsRequest = {
    provider: "groq",
    job: { company: "Acme", title: "Frontend Engineer", posting: POSTING },
    cv: { text: "Sam Doe. Frontend developer, 3 years of React and TypeScript at Rawaj.", source: "text" },
    questions: [{ text: "Why us?", wordLimit: 100 }, { text: "Expected salary?" }],
};
const SAVED: SavedAnswer[] = [{ label: "Expected salary", answer: "30,000 EGP a month" }];
const GOOD = "=== ANSWER 1 ===\nBASIS: cv, posting\nI build React dashboards and want to do it for logistics teams.\n=== ANSWER 2 ===\nBASIS: saved\n30,000 EGP a month.";

function fakeAi(replies: Array<Partial<AiCompletion>>) {
    const requests: AiCompletionRequest[] = [];
    const client = {
        provider: "groq",
        async complete(req: AiCompletionRequest): Promise<AiCompletion> {
            requests.push(req);
            const next = replies[Math.min(requests.length - 1, replies.length - 1)];
            return { text: GOOD, finishReason: "stop", provider: "groq", model: "m", usage: null, ...next };
        },
        async verifyKey() {},
    } as unknown as AiClient;
    return { client, requests };
}

function useCase(replies: Array<Partial<AiCompletion>>, saved: SavedAnswer[] = SAVED) {
    const ai = fakeAi(replies);
    const reader = { forUser: async () => saved };
    return { ai, run: () => new AnswerApplicationQuestionsUseCase(reader, async () => ai.client).execute({ id: "u1" }, request) };
}

test("answers every question in order, with the saved answers in the prompt", async () => {
    const { ai, run } = useCase([{}]);
    const result = await run();
    assert.equal(result.answers.length, 2);
    assert.equal(result.answers[1].status, "answered");
    assert.equal(result.provider, "groq");
    assert.equal(result.model, "m");
    assert.match(ai.requests[0].messages[0].content, /- Expected salary: 30,000 EGP a month/);
    assert.equal(ai.requests[0].reasoning, "medium");
});

test("a skill the answers claim that the CV and saved answers never name is listed", async () => {
    const text = "=== ANSWER 1 ===\nBASIS: cv\nI led our GraphQL migration at Rawaj.\n=== ANSWER 2 ===\nBASIS: saved\n30,000 EGP a month.";
    const { run } = useCase([{ text }]);
    const result = await run();
    assert.deepEqual(result.unsupportedSkills, ["GraphQL"]);
});

test("a reply cut at the token limit is retried once at low reasoning", async () => {
    const { ai, run } = useCase([{ finishReason: "length" }, {}]);
    const result = await run();
    assert.equal(ai.requests.length, 2);
    assert.equal(ai.requests[1].reasoning, "low");
    assert.ok((ai.requests[1].maxTokens ?? 0) < (ai.requests[0].maxTokens ?? 0));
    assert.equal(result.answers.length, 2);
});

test("two replies cut at the token limit are a 503", async () => {
    const { run } = useCase([{ finishReason: "length" }]);
    await assert.rejects(run(), ServiceUnavailableError);
});

test("a reply with no answer sections is a 503", async () => {
    const { run } = useCase([{ text: "Sure! Here are some thoughts." }]);
    await assert.rejects(run(), (error: unknown) => error instanceof ServiceUnavailableError && /usable answers/.test(error.message));
});

test("with no saved answers, a saved-only answer becomes needs-you", async () => {
    const { run } = useCase([{}], []);
    const result = await run();
    assert.equal(result.answers[1].status, "needs-you");
});
