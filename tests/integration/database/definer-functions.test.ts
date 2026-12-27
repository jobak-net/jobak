import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getPool } from "@/backend/shared/database";

import { useTestDatabase } from "../../support/database";

/**
 * A SECURITY DEFINER function runs with its owner's rights, and Supabase's Data
 * API exposes every function `anon` or `authenticated` may execute as an RPC.
 * None of ours may be executable by either (027, 028).
 *
 * Plain Postgres grants new functions to PUBLIC, Supabase to anon and
 * authenticated directly; this test sees the first, and the architecture rule
 * `tests/architecture/definer-functions.test.ts` checks the migrations for the second.
 */
describe("SECURITY DEFINER functions", () => {
    useTestDatabase();

    test("anon and authenticated can execute none of them", async () => {
        const { rows } = await getPool().query<{ fn: string; role: string }>(
            `SELECT p.oid::regprocedure::text AS fn, r.role
               FROM pg_proc p
               JOIN pg_namespace n ON n.oid = p.pronamespace
              CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(role)
              WHERE n.nspname = 'public'
                AND p.prosecdef
                AND has_function_privilege(r.role, p.oid, 'EXECUTE')
              ORDER BY 1, 2`,
        );
        assert.deepEqual(rows.map((r) => `${r.role} → ${r.fn}`), []);
    });

    test("the service role keeps the functions outside workflows call", async () => {
        const called = [
            "upsert_company(text)",
            "companies_to_enrich(integer,integer)",
            "apply_company_enrichment(integer,text,text,text,text)",
            "next_linkedin_posts(integer,integer)",
            "mark_linkedin_posted(uuid,text)",
            "match_candidate_jobs(uuid,integer)",
            "collect_targets_public(integer)",
            "collect_targets_private(integer)",
        ];
        const { rows } = await getPool().query<{ fn: string; ok: boolean }>(
            `SELECT fn, has_function_privilege('service_role', fn, 'EXECUTE') AS ok FROM unnest($1::text[]) AS fn`,
            [called],
        );
        assert.deepEqual(rows.filter((r) => !r.ok).map((r) => r.fn), []);
    });
});
