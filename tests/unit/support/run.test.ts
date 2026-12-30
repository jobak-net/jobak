import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { after, describe, test } from "node:test";

// run.mjs is plain ESM (it runs before tsx is loaded), so it's imported dynamically.
const runner = import("../../support/run.mjs");

describe("run.mjs", () => {
    const dir = mkdtempSync(join(tmpdir(), "jobak-run-"));
    after(() => rmSync(dir, { recursive: true, force: true }));

    test("findTestFiles finds nested files", async () => {
        const { findTestFiles } = await runner;
        mkdirSync(join(dir, "a", "b"), { recursive: true });
        writeFileSync(join(dir, "a", "b", "x.test.ts"), "");
        writeFileSync(join(dir, "y.test.ts"), "");
        writeFileSync(join(dir, "z.ts"), "");

        assert.deepEqual(findTestFiles(dir), [join(dir, "a", "b", "x.test.ts"), join(dir, "y.test.ts")]);
    });

    test("testEnv strips SUPABASE_DB_URL", async () => {
        const { testEnv } = await runner;
        const env = testEnv("integration", {
            SUPABASE_DB_URL: "postgres://real",
            DATABASE_URL: "postgres://real-too",
            RATE_LIMIT_FEEDBACK: "off",
            PATH: "p",
        });

        assert.equal(env.SUPABASE_DB_URL, undefined);
        assert.equal(env.DATABASE_URL, undefined);
        assert.equal(env.RATE_LIMIT_FEEDBACK, undefined);
        assert.equal(env.PATH, "p");
        assert.equal(env.AUTH_ENABLED, "false");
        assert.equal(env.NODE_ENV, "test");
    });

    test("unreachable server fails fast with the db:test:up hint", () => {
        const started = Date.now();
        const run = spawnSync(process.execPath, ["tests/support/run.mjs", "integration"], {
            env: { ...process.env, TEST_DATABASE_URL: "postgres://x:x@127.0.0.1:1/none_test?sslmode=disable" },
            encoding: "utf8",
            timeout: 20_000,
        });
        assert.equal(run.status, 1);
        assert.ok(Date.now() - started < 10_000, "took over 10 s");
        assert.match(run.stderr, /pnpm db:test:up/);
    });
});
