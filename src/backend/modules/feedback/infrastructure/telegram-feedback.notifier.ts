import "server-only";

import { enforceRateLimit } from "@/backend/shared/rate-limit";

import { feedbackAlertText, type NewFeedback } from "../domain/feedback";
import type { FeedbackNotifier } from "../domain/feedback-notifier";

const TIMEOUT_MS = 5_000;

interface Dependencies {
    env: Record<string, string | undefined>;
    fetch: typeof fetch;
    /** Counts one call to Telegram (`enforceRateLimit("telegram", …)`); throws when over. */
    countCall: () => Promise<unknown>;
}

/**
 * Sends each submission to the team's Telegram chat: the same bot and chat as
 * the scraper's collection alert. Configured by `TELEGRAM_BOT_TOKEN` and
 * `TELEGRAM_CHAT_ID`, read on every call; without both it sends nothing, so a
 * self-hosted install needs no Telegram.
 *
 * Plain text (no `parse_mode`), so a message can't inject markup or links
 * into the alert. The token is part of the URL: it is never put in an error.
 */
export class TelegramFeedbackNotifier implements FeedbackNotifier {
    private readonly deps: Dependencies;

    constructor(deps: Partial<Dependencies> = {}) {
        this.deps = {
            env: deps.env ?? process.env,
            fetch: deps.fetch ?? ((...args) => fetch(...args)),
            countCall: deps.countCall ?? (() => enforceRateLimit("telegram", "global")),
        };
    }

    async notify(entry: NewFeedback): Promise<void> {
        const token = this.deps.env.TELEGRAM_BOT_TOKEN?.trim();
        const chatId = this.deps.env.TELEGRAM_CHAT_ID?.trim();
        if (!token || !chatId) return;

        await this.deps.countCall();
        const response = await this.deps.fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ chat_id: chatId, text: feedbackAlertText(entry), disable_web_page_preview: true }),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`Telegram refused the feedback alert (HTTP ${response.status})`);
    }
}
