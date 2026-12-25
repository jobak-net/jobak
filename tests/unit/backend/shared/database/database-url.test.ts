import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { resolveDatabaseUrl } from "@/backend/shared/database/database-url";

const LOCAL = "postgres://jobak:local-secret@localhost:5432/jobak";
const HOSTED = "postgresql://postgres:hosted-secret@db.example.supabase.co:5432/postgres";

describe("resolveDatabaseUrl", () => {
    test("uses DATABASE_URL", () => {
        assert.equal(resolveDatabaseUrl({ DATABASE_URL: LOCAL }), LOCAL);
    });

    test("falls back to SUPABASE_DB_URL", () => {
        assert.equal(resolveDatabaseUrl({ SUPABASE_DB_URL: HOSTED }), HOSTED);
    });

    test("the same URL in both is fine", () => {
        assert.equal(resolveDatabaseUrl({ DATABASE_URL: HOSTED, SUPABASE_DB_URL: HOSTED }), HOSTED);
    });

    test("different URLs in both refuse", () => {
        assert.throws(
            () => resolveDatabaseUrl({ DATABASE_URL: LOCAL, SUPABASE_DB_URL: HOSTED }),
            (error: Error) =>
                error.message.includes("DATABASE_URL") &&
                error.message.includes("SUPABASE_DB_URL") &&
                !error.message.includes("local-secret") &&
                !error.message.includes("hosted-secret"),
        );
    });

    test("neither set names both", () => {
        assert.throws(
            () => resolveDatabaseUrl({}),
            (error: Error) => error.message.includes("DATABASE_URL") && error.message.includes("SUPABASE_DB_URL"),
        );
    });

    test("a value that isn't postgres:// or postgresql:// is refused", () => {
        assert.throws(
            () => resolveDatabaseUrl({ DATABASE_URL: "base-url-placeholder-with-secret" }),
            (error: Error) => error.message.includes("base-url-pla") && !error.message.includes("with-secret"),
        );
    });
});
