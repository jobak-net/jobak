import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { POST } from "@/app/api/v1/(public)/feedback/route";
import { getPool } from "@/backend/shared/database";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";

const PATH = "/api/v1/feedback";
const FEEDBACK = { category: "bug", message: "The matches page shows nothing.", pagePath: "/dashboard" };

/**
 * Each stored submission is sent to the team's Telegram chat
 * (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`). Telegram itself is stubbed: no
 * test calls it.
 */
describe("feedback alert", () => {
    useTestDatabase();

    const realFetch = globalThis.fetch;
    const sent: { url: string; body: { chat_id: string; text: string } }[] = [];

    function stubTelegram(status: number) {
        sent.length = 0;
        globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
            sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
            return new Response("{}", { status });
        }) as typeof fetch;
    }

    afterEach(() => {
        globalThis.fetch = realFetch;
        delete process.env.TELEGRAM_BOT_TOKEN;
        delete process.env.TELEGRAM_CHAT_ID;
    });

    test("with a bot configured, stored feedback is sent to the chat", async () => {
        process.env.TELEGRAM_BOT_TOKEN = "123:test";
        process.env.TELEGRAM_CHAT_ID = "-100777";
        stubTelegram(200);

        const response = await call(POST, { method: "POST", path: PATH, body: FEEDBACK, headers: { "x-forwarded-for": "203.0.113.1" } });

        assert.equal(response.status, 200);
        assert.equal(sent.length, 1);
        assert.equal(sent[0]!.url, "https://api.telegram.org/bot123:test/sendMessage");
        assert.equal(sent[0]!.body.chat_id, "-100777");
        assert.match(sent[0]!.body.text, /New feedback: bug[\s\S]*The matches page shows nothing\./);
    });

    test("a refused alert still stores the feedback and answers received", async (t) => {
        t.mock.method(console, "warn", () => {});
        process.env.TELEGRAM_BOT_TOKEN = "123:test";
        process.env.TELEGRAM_CHAT_ID = "-100777";
        stubTelegram(500);
        await getPool().query("DELETE FROM feedback");

        const response = await call(POST, { method: "POST", path: PATH, body: FEEDBACK, headers: { "x-forwarded-for": "203.0.113.2" } });

        assert.equal(response.status, 200);
        assert.equal(sent.length, 1);
        const stored = await getPool().query("SELECT count(*)::int AS n FROM feedback");
        assert.equal(stored.rows[0].n, 1);
    });

    test("without a bot configured, nothing is sent", async () => {
        stubTelegram(200);
        const response = await call(POST, { method: "POST", path: PATH, body: FEEDBACK, headers: { "x-forwarded-for": "203.0.113.3" } });
        assert.equal(response.status, 200);
        assert.equal(sent.length, 0);
    });
});
