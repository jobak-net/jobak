import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { POST } from "@/app/api/v1/(public)/feedback/route";
import { getPool } from "@/backend/shared/database";
import type { FeedbackReceipt } from "@/shared/contracts/feedback";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";

const PATH = "/api/v1/feedback";
const FEEDBACK = { category: "feature", message: "Please add a dark mode to the dashboard." };

describe("feedback", () => {
    useTestDatabase();

    test("POST valid feedback answers a receipt and stores it", async () => {
        const response = await call<FeedbackReceipt>(POST, { method: "POST", path: PATH, body: FEEDBACK });
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, { received: true });
        const stored = await getPool().query("SELECT message FROM feedback");
        assert.deepEqual(stored.rows.map((row) => row.message), [FEEDBACK.message]);
    });

    test("a too-short message is 400 validation", async () => {
        const response = await call<{ code: string }>(POST, { method: "POST", path: PATH, body: { ...FEEDBACK, message: "short" } });
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });

    // Security: the `feedback` policy allows 3 posts a minute per sender, and the
    // limit runs before validation, so junk counts too. The two tests above
    // spent 2 of the owner's 3 (tests in a file run in order).
    test("over the limit in a minute is 429 rate-limited", async () => {
        const responses = [];
        for (let i = 0; i < 3; i++) {
            responses.push(await call<{ code?: string }>(POST, { method: "POST", path: PATH, body: FEEDBACK }));
        }
        assert.deepEqual(responses.map((response) => response.status), [200, 429, 429]);
        assert.equal(responses[2]!.body.code, "rate-limited");
    });
});
