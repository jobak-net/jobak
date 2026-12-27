import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { type Exception, report, type Source } from "./lib/source";
import { checkDefinerFunctions } from "./rules/definer-functions";

const GUIDE = "docs/technical/backend/database.md";
const MIGRATIONS = "db/supabase";

const EXCEPTIONS: Exception[] = [];

test("catches a broken fixture", () => {
    const violations = checkDefinerFunctions([
        {
            path: "db/supabase/100_fixture.sql",
            text: `
-- only PUBLIC: anon and authenticated keep their direct grant
CREATE OR REPLACE FUNCTION wipe(p_days INT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN DELETE FROM jobs; END; $$;
REVOKE ALL ON FUNCTION wipe(INT) FROM PUBLIC;

-- revoked properly
CREATE FUNCTION safe() RETURNS INT LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1; $$;
REVOKE ALL ON FUNCTION safe() FROM PUBLIC, anon, authenticated;

-- an ordinary function needs nothing; "SECURITY DEFINER" in its body doesn't count
CREATE FUNCTION plain() RETURNS TEXT LANGUAGE sql AS $$ SELECT 'SECURITY DEFINER'; $$;

-- definer, defined later than its revoke elsewhere is fine; this one has none
CREATE FUNCTION open_door() RETURNS VOID
LANGUAGE sql AS $body$ SELECT 1; $body$ SECURITY DEFINER;

/* a block comment before the statement; it mentions CREATE FUNCTION too */
CREATE FUNCTION behind_comment() RETURNS VOID LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1; $$;
`,
        },
    ]);
    assert.deepEqual(
        violations.map((v) => `${v.line} ${v.message}`),
        [
            "3 SECURITY DEFINER function wipe() is never revoked from PUBLIC, anon and authenticated",
            "16 SECURITY DEFINER function open_door() is never revoked from PUBLIC, anon and authenticated",
            "20 SECURITY DEFINER function behind_comment() is never revoked from PUBLIC, anon and authenticated",
        ],
    );
});

test("every migration follows it", () => {
    const migrations: Source[] = readdirSync(MIGRATIONS)
        .filter((name) => name.endsWith(".sql"))
        .sort()
        .map((name) => ({ path: `${MIGRATIONS}/${name}`, text: readFileSync(`${MIGRATIONS}/${name}`, "utf8") }));
    assert.deepEqual(report("definer-functions", GUIDE, checkDefinerFunctions(migrations), EXCEPTIONS), []);
});
