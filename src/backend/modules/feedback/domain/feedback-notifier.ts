import type { NewFeedback } from "./feedback";

/**
 * Tells the team a submission arrived. A port, so the use case never names the
 * channel (today Telegram, `infrastructure/telegram-feedback.notifier.ts`).
 * Throws when the message couldn't be sent; the use case logs it and carries on.
 */
export interface FeedbackNotifier {
    notify(entry: NewFeedback): Promise<void>;
}
