import assert from "node:assert/strict";
import { test } from "node:test";

import { isTest, listSources, report } from "./lib/source";
import { checkModuleShape } from "./rules/module-shape";

const GUIDE = "docs/technical/frontend/architecture.md";

test("catches a broken fixture", () => {
    const violations = checkModuleShape([
        { path: "src/frontend/modules/billing/components/x.tsx", text: `export const X = 1;` },
        { path: "src/frontend/modules/billing/server.ts", text: `export { load } from "./api/loader";` },
        { path: "src/frontend/modules/invoices/index.ts", text: `export {};` },
        { path: "src/frontend/modules/invoices/server.ts", text: `import "server-only";\nexport {};` },
        { path: "src/backend/modules/billing/domain/invoice.ts", text: `import { Pg } from "../infrastructure/pg-invoices";` },
    ]);
    // billing has no index.ts; billing/server.ts lacks server-only; domain imports infrastructure
    assert.equal(violations.length, 3);
});

test("the codebase follows it", () => {
    const sources = [
        ...listSources("src/frontend/modules", (path) => !isTest(path)),
        ...listSources("src/backend/modules", (path) => path.includes("/domain/") && !isTest(path)),
    ];
    assert.deepEqual(report("module-shape", GUIDE, checkModuleShape(sources), []), []);
});
