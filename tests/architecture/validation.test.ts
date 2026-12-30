import assert from "node:assert/strict";
import { test } from "node:test";

import { type Exception, isTest, listSources, report } from "./lib/source";
import { checkValidation } from "./rules/validation";

const GUIDE = "docs/technical/backend/api.md";
const EXCEPTIONS: Exception[] = [
    {
        file: "src/backend/modules/ai-tools/skills/validation/skill-params-schema.ts",
        reason: "the params of two nested routes ([skill] and [skill]/versions/[version]); the second extends the first",
    },
];

test("catches a broken fixture", () => {
    const violations = checkValidation([
        {
            path: "src/backend/modules/billing/validation/invoice-schema.ts",
            text: `import { z } from "zod";
                export const invoiceSchema = z.object({ amount: z.number() });
                export const otherSchema = z.string();`,
        },
        {
            path: "src/app/api/v1/(billing)/invoices/[id]/route.ts",
            text: `import { invoiceSchema } from "@/backend/modules/billing/validation/invoice-schema";
                export const PUT = withMiddlewares({ label: "x", auth: "required", body: invoiceSchema }, async () => ({}));`,
        },
    ]);
    // two schemas in one file; the body schema has no satisfies; [id] without params
    assert.equal(violations.length, 3);
});

test("the codebase follows it", () => {
    const sources = [
        ...listSources("src/backend/modules", (path) => path.includes("/validation/") && !isTest(path)),
        ...listSources("src/app/api", (path) => path.endsWith("/route.ts")),
    ];
    assert.deepEqual(report("validation", GUIDE, checkValidation(sources), EXCEPTIONS), []);
});
