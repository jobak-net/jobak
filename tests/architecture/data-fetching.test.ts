import assert from "node:assert/strict";
import { test } from "node:test";

import { type Exception, isTest, listSources, report } from "./lib/source";
import { checkDataFetching } from "./rules/data-fetching";

const GUIDE = "docs/technical/frontend/data-fetching.md";
const EXCEPTIONS: Exception[] = [];

test("catches a broken fixture", () => {
    const violations = checkDataFetching([
        {
            path: "src/frontend/modules/billing/components/invoices.tsx",
            text: `useEffect(() => { fetch("/api/v1/invoices"); }, []);
                const client = { fetch };
                const token = source.fetch({ room: "x" });
                type F = typeof fetch;`,
        },
        { path: "src/frontend/shared/api/client-fetch.ts", text: `export const go = () => fetch("/x");` },
    ]);
    // the call, and the shorthand { fetch }; not the method call or the type
    assert.equal(violations.length, 2);
});

test("the codebase follows it", () => {
    const sources = [
        ...listSources("src/frontend", (path) => !isTest(path)),
        ...listSources("src/app", (path) => !path.startsWith("src/app/api/") && !isTest(path)),
    ];
    assert.deepEqual(report("data-fetching", GUIDE, checkDataFetching(sources), EXCEPTIONS), []);
});
