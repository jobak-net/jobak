-- ============================================================
-- Jobak — job listings are public through Jobak's endpoints, not the database
-- Applied in order by the migration runner (pnpm db:migrate). Safe to re-run.
-- ============================================================
--
-- 001, 006 and 009 let `anon` (and `authenticated`) read `jobs`, `companies`,
-- `sources` and `regions`. Those roles exist for Supabase's REST API
-- (`<project>.supabase.co/rest/v1/...`), and the anon key is public by design,
-- so anyone could copy the whole pool there, around our rate limits, field
-- choices and description cleaning.
--
-- Nothing in `src/` uses that path: there is no Supabase client and no anon
-- key. The backend connects over DATABASE_URL as the table owner, which RLS
-- does not restrict, so the public board (`GET /api/v1/job-board`) keeps
-- working. Visitors read listings there; self-hosted installs read the feed
-- (`GET /api/v1/jobs/feed`).
--
-- RLS stays on: a role with no policy reads nothing, even if a default grant
-- comes back. Spec: docs/technical/design-records/specs/2026-12-25-job-pipeline-split-services.md

DROP POLICY IF EXISTS "Anyone can read active jobs"            ON jobs;
DROP POLICY IF EXISTS "Authenticated users can read jobs"      ON jobs;
DROP POLICY IF EXISTS "Anyone can read companies"              ON companies;
DROP POLICY IF EXISTS "Authenticated users can read companies" ON companies;
DROP POLICY IF EXISTS "Public read sources"                    ON sources;
DROP POLICY IF EXISTS "Public read regions"                    ON regions;

REVOKE ALL ON jobs, companies, sources, regions FROM anon, authenticated;

ALTER TABLE jobs      ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE sources   ENABLE ROW LEVEL SECURITY;
ALTER TABLE regions   ENABLE ROW LEVEL SECURITY;
