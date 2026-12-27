import assert from "node:assert/strict";
import { test } from "node:test";

import { feedbackAlertText } from "@/backend/modules/feedback/domain/feedback";

const ENTRY = { category: "bug" as const, message: "The matches page is empty.", email: null, pagePath: "/dashboard", userId: null };

test("the alert names the category, the page, the sender kind and the message", () => {
    assert.equal(
        feedbackAlertText(ENTRY),
        "New feedback: bug\nFrom: anonymous, on /dashboard\n\nThe matches page is empty.",
    );
});

test("a signed-in sender and a reply address are shown, without the user id", () => {
    const text = feedbackAlertText({ ...ENTRY, userId: "user_123", email: "a@b.co", pagePath: null });
    assert.match(text, /^From: a member\nReply to: a@b\.co$/m);
    assert.doesNotMatch(text, /user_123/);
});

test("the longest submission is cut to fit one Telegram message", () => {
    // The form allows 4000 characters, a 300-character page path and a 200-character address.
    const longest = { ...ENTRY, message: "x".repeat(4000), pagePath: `/${"p".repeat(299)}`, email: `${"e".repeat(190)}@mail.com` };
    const text = feedbackAlertText(longest);
    assert.ok(text.length <= 4096, `${text.length} characters`);
    assert.match(text, /…$/);
});
