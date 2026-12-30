import assert from "node:assert/strict";
import { test } from "node:test";

import { isTest, listSources, report } from "./lib/source";
import { checkAiProviders } from "./rules/ai-providers";

const GUIDE = "docs/technical/backend/ai-providers.md";

test("catches a broken fixture", () => {
    const violations = checkAiProviders([
        {
            path: "src/backend/modules/ai-tools/cover-letter/application/x.ts",
            text: `import OpenAI from "openai";
                import { decryptSecret } from "@/backend/shared/crypto";
                const url = "https://api.anthropic.com/v1/messages";`,
        },
        {
            path: "src/backend/modules/integrations/ai/infrastructure/providers/anthropic.client.ts",
            text: `const url = "https://api.anthropic.com/v1/messages";`,
        },
    ]);
    // the SDK import, decryptSecret outside its place, the provider URL
    assert.equal(violations.length, 3);
});

test("the codebase follows it", () => {
    const sources = listSources("src", (path) => !isTest(path));
    assert.deepEqual(report("ai-providers", GUIDE, checkAiProviders(sources), []), []);
});
