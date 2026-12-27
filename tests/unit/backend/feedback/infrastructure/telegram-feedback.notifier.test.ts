import assert from "node:assert/strict";
import { test } from "node:test";

import { TelegramFeedbackNotifier } from "@/backend/modules/feedback/infrastructure/telegram-feedback.notifier";

const ENTRY = { category: "feature" as const, message: "Please add a dark mode.", email: null, pagePath: null, userId: null };
const ENV = { TELEGRAM_BOT_TOKEN: "123:abc", TELEGRAM_CHAT_ID: "-100200" };

function setup(env: Record<string, string | undefined>, response = new Response("{}", { status: 200 })) {
    const calls: { url: string; init: RequestInit }[] = [];
    const order: string[] = [];
    const notifier = new TelegramFeedbackNotifier({
        env,
        fetch: (async (url: string, init: RequestInit) => {
            order.push("fetch");
            calls.push({ url, init });
            return response;
        }) as unknown as typeof fetch,
        countCall: async () => void order.push("count"),
    });
    return { notifier, calls, order };
}

test("without a bot token or chat id it sends nothing", async () => {
    for (const env of [{}, { TELEGRAM_BOT_TOKEN: "123:abc" }, { TELEGRAM_CHAT_ID: "-100200" }, { TELEGRAM_BOT_TOKEN: " ", TELEGRAM_CHAT_ID: " " }]) {
        const { notifier, order } = setup(env);
        await notifier.notify(ENTRY);
        assert.deepEqual(order, [], JSON.stringify(env));
    }
});

test("it counts the call, then posts plain text to the chat", async () => {
    const { notifier, calls, order } = setup(ENV);
    await notifier.notify(ENTRY);
    assert.deepEqual(order, ["count", "fetch"]);
    assert.equal(calls[0]!.url, "https://api.telegram.org/bot123:abc/sendMessage");
    assert.equal(calls[0]!.init.method, "POST");
    const body = JSON.parse(String(calls[0]!.init.body));
    assert.equal(body.chat_id, "-100200");
    assert.match(body.text, /^New feedback: feature/);
    assert.equal(body.parse_mode, undefined, "plain text: a message can't inject markup");
    assert.equal(body.disable_web_page_preview, true);
});

test("a refused message is an error that doesn't carry the token", async () => {
    const { notifier } = setup(ENV, new Response("{}", { status: 401 }));
    await assert.rejects(notifier.notify(ENTRY), (error: Error) => {
        assert.match(error.message, /401/);
        assert.doesNotMatch(error.message, /123:abc/);
        return true;
    });
});
