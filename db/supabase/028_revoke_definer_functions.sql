-- ============================================================
-- Jobak — close the older SECURITY DEFINER functions to anon and authenticated
-- Applied in order by the migration runner (pnpm db:migrate). Safe to re-run.
-- ============================================================
--
-- A SECURITY DEFINER function runs with its owner's rights. Supabase grants
-- every new function in `public` to anon and authenticated directly (default
-- privileges), and its Data API exposes each one they may execute as an RPC.
-- These functions revoked from PUBLIC only, or not at all, so on Supabase
-- anyone could call them, e.g. rewrite company data (006), mark jobs posted
-- (009), change a member's profile slug (010) or read a member's matches (012)
-- given their user id.
--
-- Each is now revoked from PUBLIC, anon and authenticated, and granted to the
-- role that calls it:
--   * service_role: the company enrichment (006) and LinkedIn posting (009,
--     022) workflows, and match_candidate_jobs (012);
--   * nobody else for claim_profile_slug (010): it is only called from inside
--     set_profile_visibility (014), itself a definer function, so it runs as
--     the owner.
-- The app connects as the owner, which keeps EXECUTE on all of them.
--
-- tests/architecture/definer-functions.test.ts checks every definer function
-- has this revoke; tests/integration/database/definer-functions.test.ts checks
-- the result.

-- ── 006: companies ───────────────────────────────────────────
REVOKE ALL ON FUNCTION upsert_company(TEXT)                                 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION companies_to_enrich(INT, INT)                        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION apply_company_enrichment(INTEGER, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION upsert_company(TEXT)                                 TO service_role;
GRANT EXECUTE ON FUNCTION companies_to_enrich(INT, INT)                        TO service_role;
GRANT EXECUTE ON FUNCTION apply_company_enrichment(INTEGER, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- ── 009, 022: LinkedIn posting ───────────────────────────────
REVOKE ALL ON FUNCTION next_linkedin_posts(INT, INT)   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mark_linkedin_posted(UUID, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION next_linkedin_posts(INT, INT)   TO service_role;
GRANT EXECUTE ON FUNCTION mark_linkedin_posted(UUID, TEXT) TO service_role;

-- ── 010: public profiles ─────────────────────────────────────
REVOKE ALL ON FUNCTION claim_profile_slug(UUID, TEXT) FROM PUBLIC, anon, authenticated;

-- ── 012: matching ────────────────────────────────────────────
REVOKE ALL ON FUNCTION match_candidate_jobs(UUID, INT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION match_candidate_jobs(UUID, INT) TO service_role;
