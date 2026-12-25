// `pnpm check:apify live` saves a fixture where the catalogue test reads it.
// The script runs on import, so this reads its FIXTURES path from the source.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";

const ROOT = resolve(__dirname, "../../..");
const CATALOGUE_FIXTURES = join(ROOT, "tests/unit/frontend/job-collection/config/actors/__fixtures__");

test("apify-check writes fixtures to the folder the catalogue test reads", () => {
    const source = readFileSync(join(ROOT, "scripts/apify-check.ts"), "utf8");
    const match = source.match(/const FIXTURES = join\(__dirname, "([^"]+)"\)/);
    assert.ok(match, "FIXTURES = join(__dirname, \"…\") not found in scripts/apify-check.ts");
    assert.equal(resolve(ROOT, "scripts", match[1]!), CATALOGUE_FIXTURES);
    assert.ok(existsSync(CATALOGUE_FIXTURES));
});
