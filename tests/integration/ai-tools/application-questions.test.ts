import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { POST as answer } from "@/app/api/v1/(ai-tools)/ai-tools/application-questions/route";
import { GET as getMe } from "@/app/api/v1/(account)/me/route";
import { PUT as setSavedAnswers } from "@/app/api/v1/(account)/applicant/saved-answers/route";
import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import { PgAiSettingsRepository } from "@/backend/modules/integrations/ai/infrastructure/pg-ai-settings.repository";
import { encryptSecret } from "@/backend/shared/crypto";
import { getPool } from "@/backend/shared/database";
import type { AccountStatus } from "@/shared/contracts/account";
import type { ApplicationQuestionsRequest, ApplicationQuestionsResponse } from "@/shared/contracts/application-questions";

import { startGroqStub } from "../../support/ai-provider-stub";
import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";

const PATH = "/api/v1/ai-tools/application-questions";
// A made-up key; the stub answers instead of Groq. gitleaks:allow
const STUB_KEY = "gsk-test-stub-key"; // gitleaks:allow

const BODY: ApplicationQuestionsRequest = {
    provider: "groq",
    job: {
        company: "Acme",
        title: "Frontend Engineer",
        posting: "We are hiring a frontend engineer to build our React dashboard for logistics teams in Cairo.",
    },
    cv: { text: `Sam Doe. Frontend developer. ${"Built React dashboards for logistics teams at Rawaj. ".repeat(5)}`, source: "text" },
    questions: [{ text: "Why do you want to join Acme?", wordLimit: 80 }, { text: "What is your expected salary?" }],
};
const REPLY =
    "=== ANSWER 1 ===\nBASIS: cv, posting\nI build React dashboards for logistics teams, which is the work you describe.\n=== ANSWER 2 ===\nBASIS: saved\n30,000 EGP a month.";

/** POST /api/v1/ai-tools/application-questions, on the member's own (stubbed) Groq key. */
describe("ai tools: application questions", () => {
    useTestDatabase();
    let stub: { stop(): void; calls(): number } | undefined;

    afterEach(async () => {
        stub?.stop();
        stub = undefined;
        await getPool().query("DELETE FROM rate_limits");
    });

    async function owner(): Promise<string> {
        return (await call<AccountStatus>(getMe, { path: "/api/v1/me" })).body.user.id;
    }

    const post = () => call<ApplicationQuestionsResponse & { code?: string }>(answer, { method: "POST", path: PATH, body: BODY });

    test("without a connected AI: 409 ai-not-connected, and no call", async () => {
        await owner();
        stub = startGroqStub(() => REPLY);
        const res = await post();
        assert.equal(res.status, 409);
        assert.equal(res.body.code, "ai-not-connected");
        assert.equal(stub.calls(), 0);
    });

    test("answers every question in order, with the saved answers in the prompt", async () => {
        const userId = await owner();
        await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });
        await call(setSavedAnswers, {
            method: "PUT",
            path: "/api/v1/applicant/saved-answers",
            body: { savedAnswers: [{ label: "Expected salary", answer: "30,000 EGP a month" }] },
        });
        await new PgAiSettingsRepository().saveKey(userId, "groq", await encryptSecret(STUB_KEY), null);
        let prompt = "";
        stub = startGroqStub(({ messages }) => {
            prompt = messages.at(-1)?.content ?? "";
            return REPLY;
        });

        const res = await post();

        assert.equal(res.status, 200);
        assert.equal(stub.calls(), 1);
        assert.match(prompt, /- Expected salary: 30,000 EGP a month/);
        assert.deepEqual(
            res.body.answers.map((a) => a.status),
            ["answered", "answered"],
        );
        const second = res.body.answers[1];
        assert.equal(second.status === "answered" && second.text, "30,000 EGP a month.");
        assert.equal(res.body.provider, "groq");
        assert.deepEqual(res.body.unsupportedSkills, []);
    });
});
