import assert from "node:assert/strict";
import { test } from "node:test";

import { type Exception, isTest, listSources, report } from "./lib/source";
import { checkRateLimits } from "./rules/rate-limits";

const GUIDE = "docs/technical/backend/rate-limit.md";
const EXCEPTIONS: Exception[] = [
    {
        file: "src/backend/modules/integrations/ai/infrastructure/http.ts",
        reason: "only the provider clients call it, and base-ai-client.ts runs enforceRateLimit before every call",
    },
];

test("catches a broken fixture", () => {
    const violations = checkRateLimits([
        { path: "src/backend/modules/billing/infrastructure/stripe.ts", text: `export const pay = () => fetch("https://api.stripe.com");` },
        {
            path: "src/backend/modules/billing/infrastructure/ok.ts",
            text: `export async function pay() { await enforceRateLimit("stripe", "k"); return fetch("https://api.stripe.com"); }`,
        },
        { path: "src/backend/modules/billing/infrastructure/comment.ts", text: `// fetch() is not called here` },
    ]);
    assert.equal(violations.length, 1);
});

test("the codebase follows it", () => {
    const sources = listSources("src/backend", (path) => !isTest(path));
    assert.deepEqual(report("rate-limits", GUIDE, checkRateLimits(sources), EXCEPTIONS), []);
});
