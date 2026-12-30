import assert from "node:assert/strict";
import { test } from "node:test";

import { listSources, report } from "./lib/source";
import { checkTestLocation } from "./rules/test-location";

const GUIDE = "docs/technical/operations/testing.md";

test("catches a broken fixture", () => {
    const violations = checkTestLocation([
        "src/frontend/modules/billing/lib/price.test.ts",
        "src/backend/modules/billing/domain/invoice.spec.ts",
        "tests/unit/frontend/billing/price-card.test.tsx",
        "tests/unit/frontend/billing/lib/price.test.ts",
        "src/frontend/modules/billing/lib/price.ts",
    ]);
    // the two under src/, and the .tsx test the runner wouldn't find
    assert.deepEqual(violations.map((violation) => violation.file), [
        "src/frontend/modules/billing/lib/price.test.ts",
        "src/backend/modules/billing/domain/invoice.spec.ts",
        "tests/unit/frontend/billing/price-card.test.tsx",
    ]);
});

test("the codebase follows it", () => {
    const paths = [...listSources("src", () => true), ...listSources("tests", () => true)].map((source) => source.path);
    assert.deepEqual(report("test-location", GUIDE, checkTestLocation(paths), []), []);
});
