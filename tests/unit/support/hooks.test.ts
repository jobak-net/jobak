import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, test } from "node:test";

import { revalidations, resetRevalidations } from "../../support/stubs/next-cache";
import { clearCookies, cookies, setCookie } from "../../support/stubs/next-headers";

describe("test hooks", () => {
    test("a server-only module loads", async () => {
        resetRevalidations();
        const { saveAndRevalidate } = await import("./fixtures/uses-next");
        saveAndRevalidate();
    });

    test("revalidations are recorded", () => {
        assert.deepEqual(revalidations(), [{ path: "/dashboard", type: "layout" }]);
    });

    test("the cookie jar round-trips", async () => {
        clearCookies();
        setCookie("jobak_ref", "abc");
        const jar = await cookies();
        assert.equal(jar.get("jobak_ref")?.value, "abc");
        jar.delete("jobak_ref");
        assert.equal((await cookies()).get("jobak_ref"), undefined);
    });

    // Any process with the hooks, including a single file run from the
    // debugger without run.mjs, starts with no way to reach a real database.
    test("a test process never inherits a real database's variables", () => {
        const result = spawnSync(
            process.execPath,
            ["--import", "tsx", "--import", "./tests/support/hooks.mjs", "-e",
                "console.log(JSON.stringify([process.env.DATABASE_URL, process.env.SUPABASE_DB_URL, process.env.SUPABASE_DB_CA_CERT, process.env.RATE_LIMIT_FEEDBACK_MAX]))"],
            {
                encoding: "utf8",
                env: {
                    ...process.env,
                    DATABASE_URL: "postgres://me:secret@db.example.com:5432/jobak",
                    SUPABASE_DB_URL: "postgres://me:secret@db.example.com:5432/postgres",
                    SUPABASE_DB_CA_CERT: "cert",
                    RATE_LIMIT_FEEDBACK_MAX: "1000",
                },
            },
        );
        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(JSON.parse(result.stdout.trim()), [null, null, null, null]);
    });
});
