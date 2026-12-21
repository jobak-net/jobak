import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { assertTestDatabaseUrl, DEFAULT_TEST_DATABASE_URL, serverUrl } from "../../support/database";

describe("test database safety", () => {
    test("refuses a DATABASE_URL whose database doesn't end in _test", () => {
        for (const url of ["postgres://u:p@localhost:5432/postgres", "postgres://u:p@db.example.supabase.co:5432/jobak"]) {
            assert.throws(() => assertTestDatabaseUrl(url, "DATABASE_URL"), /DATABASE_URL.*_test/);
        }
    });

    test("refuses a missing URL", () => {
        assert.throws(() => assertTestDatabaseUrl(undefined, "DATABASE_URL"), /DATABASE_URL/);
    });

    test("accepts a _test database", () => {
        assertTestDatabaseUrl("postgres://u:p@localhost:54329/jobak_ab12cd34_test?sslmode=disable", "DATABASE_URL");
    });

    test("serverUrl keeps credentials and sslmode", () => {
        const previous = process.env.TEST_DATABASE_URL;
        delete process.env.TEST_DATABASE_URL;
        try {
            const url = new URL(serverUrl("jobak_template_test"));
            assert.equal(url.username, "jobak");
            assert.equal(url.password, "jobak");
            assert.equal(url.port, "54329");
            assert.equal(url.pathname, "/jobak_template_test");
            assert.equal(url.searchParams.get("sslmode"), "disable");
        } finally {
            if (previous !== undefined) process.env.TEST_DATABASE_URL = previous;
        }
    });

    test("the runner and database.ts agree on the default URL", async () => {
        const { DEFAULT_TEST_DATABASE_URL: fromRunner } = await import("../../support/run.mjs");
        assert.equal(fromRunner, DEFAULT_TEST_DATABASE_URL);
    });
});
