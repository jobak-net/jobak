import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET, PUT } from "@/app/api/v1/(account)/ai-settings/route";
import { DELETE as removeKey } from "@/app/api/v1/(account)/ai-settings/key/[provider]/route";
import { PUT as setPreferred } from "@/app/api/v1/(account)/ai-settings/preferred/route";
import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import { GET as getMe } from "@/app/api/v1/(account)/me/route";
import { PgAiSettingsRepository } from "@/backend/modules/integrations/ai/infrastructure/pg-ai-settings.repository";
import { encryptSecret } from "@/backend/shared/crypto";
import { getPool } from "@/backend/shared/database";
import { AI_DEFAULT_MODELS, AI_MODELS } from "@/shared/ai";
import type { AccountStatus } from "@/shared/contracts/account";
import type { AiSettingsResponse } from "@/shared/contracts/ai-settings";

import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";

const PATH = "/api/v1/ai-settings";
// A made-up key: the test proves it never comes back out. gitleaks:allow marks it as known.
const SECRET_KEY = "sk-test-NEVER-RETURN-123"; // gitleaks:allow

describe("integrations: AI settings", () => {
    useTestDatabase();
    let ownerId = "";

    async function owner(): Promise<string> {
        if (!ownerId) {
            ownerId = (await call<AccountStatus>(getMe, { path: "/api/v1/me" })).body.user.id;
            // The settings live on the preferences row, so the owner needs one.
            await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });
        }
        return ownerId;
    }

    /** Saves a key the way PUT /ai-settings/key does once the provider has accepted it. */
    async function saveKey(): Promise<void> {
        const saved = await new PgAiSettingsRepository().saveKey(await owner(), "groq", await encryptSecret(SECRET_KEY), null);
        assert.equal(saved, true);
    }

    test("GET /ai-settings answers defaults", async () => {
        await owner();
        const response = await call<AiSettingsResponse>(GET, { path: PATH });
        assert.equal(response.status, 200);
        assert.deepEqual(response.body.connected, []);
        assert.deepEqual(response.body.defaults, AI_DEFAULT_MODELS);
    });

    test("PUT /ai-settings sets a listed model", async () => {
        await owner();
        const model = AI_MODELS.groq[1]!.id;
        const response = await call<AiSettingsResponse>(PUT, { method: "PUT", path: PATH, body: { provider: "groq", model } });
        assert.equal(response.status, 200);
        assert.equal(response.body.models.groq, model);
    });

    test("an unlisted model is 400 validation", async () => {
        await owner();
        const response = await call<{ code: string }>(PUT, { method: "PUT", path: PATH, body: { provider: "groq", model: "made-up-model" } });
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });

    test("DELETE /ai-settings/key/[provider] removes a saved key", async () => {
        await saveKey();
        assert.deepEqual((await call<AiSettingsResponse>(GET, { path: PATH })).body.connected, ["groq"]);
        const response = await call<AiSettingsResponse>(removeKey, {
            method: "DELETE",
            path: `${PATH}/key/groq`,
            params: { provider: "groq" },
        });
        assert.equal(response.status, 200);
        assert.deepEqual(response.body.connected, []);
    });

    test("a saved key never comes back", async () => {
        await saveKey();
        const stored = await getPool().query<{ value: string }>(
            "SELECT to_jsonb(p)::text AS value FROM user_preferences p WHERE user_id = $1",
            [await owner()],
        );
        assert.ok(!stored.rows[0]!.value.includes(SECRET_KEY), "the key is stored encrypted");

        const responses = [
            await call(GET, { path: PATH }),
            await call(PUT, { method: "PUT", path: PATH, body: { provider: "groq", model: null } }),
            await call(setPreferred, { method: "PUT", path: `${PATH}/preferred`, body: { provider: "groq" } }),
            await call(removeKey, { method: "DELETE", path: `${PATH}/key/groq`, params: { provider: "groq" } }),
        ];
        for (const response of responses) {
            const text = JSON.stringify(response.body);
            assert.ok(!text.includes(SECRET_KEY), `a response contained the key: ${text}`);
            assert.ok(!/"(key|apiKey|encrypted\w*)"\s*:/i.test(text), `a response has a key field: ${text}`);
        }
    });
});
