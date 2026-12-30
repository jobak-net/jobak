// A retry would run against the same jobak_e2e_test, where the first attempt
// already onboarded the owner, so it could only fail, and bury the real error.
import assert from "node:assert/strict";
import { test } from "node:test";

test("the e2e journey is never retried, even in CI", async () => {
    process.env.CI = "true";
    const { default: config } = await import("../../../playwright.config");
    assert.equal(config.retries, 0);
});
