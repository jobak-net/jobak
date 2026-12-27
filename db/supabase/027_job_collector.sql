-- ============================================================
-- Jobak — the collector role, jobs.updated_at, expiry and the feed cursor
-- Applied in order by the migration runner (pnpm db:migrate). Safe to re-run.
-- ============================================================
--
-- n8n (on Hugging Face) calls the scraper and writes the results straight to
-- this database. It does that as `jobak_collector`, never as the service role:
-- the role may add and refresh job listings, log runs and call the collection
-- functions, and it can't read members, matches, keys or CVs, or delete jobs.
-- A leaked n8n could pollute the public pool, not read anyone's data.
--
-- An install creates its own login user in the role, e.g.
--   CREATE ROLE jobak_n8n LOGIN PASSWORD '…' IN ROLE jobak_collector;
--
-- Spec: docs/technical/design-records/specs/2026-12-25-job-pipeline-split-services.md

-- ── 1. The role ──────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jobak_collector') THEN
    CREATE ROLE jobak_collector NOLOGIN;
  END IF;
END
$$;

-- ── 2. jobs.updated_at ───────────────────────────────────────
-- The feed (`GET /api/v1/jobs/feed`) pages by (updated_at, id). `created_at`
-- alone would miss a job that was refreshed or expired after it was imported.
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
UPDATE jobs SET updated_at = COALESCE(scraped_at, created_at, now()) WHERE updated_at IS NULL;
ALTER TABLE jobs ALTER COLUMN updated_at SET DEFAULT now();
ALTER TABLE jobs ALTER COLUMN updated_at SET NOT NULL;

CREATE OR REPLACE FUNCTION jobs_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS jobs_touch_updated_at ON jobs;
CREATE TRIGGER jobs_touch_updated_at
  BEFORE INSERT OR UPDATE ON jobs
  FOR EACH ROW EXECUTE FUNCTION jobs_touch_updated_at();

CREATE INDEX IF NOT EXISTS idx_jobs_updated_at_id ON jobs(updated_at, id);

-- ── 3. Expiry ────────────────────────────────────────────────
-- A job no collector has seen for p_days is closed. The collectors' upsert
-- refreshes scraped_at (and sets is_active again), so a job still being
-- collected never expires, and one that comes back is reopened.
CREATE OR REPLACE FUNCTION expire_stale_jobs(p_days INT DEFAULT 30)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_count INT;
BEGIN
  -- 0 or less would close every job, null would close none silently.
  IF p_days IS NULL OR p_days < 1 THEN
    RAISE EXCEPTION 'p_days must be at least 1 (got %)', p_days;
  END IF;
  UPDATE public.jobs
     SET is_active = false
   WHERE is_active
     AND scraped_at < now() - make_interval(days => p_days);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- Supabase grants new functions to anon and authenticated directly, so PUBLIC
-- alone isn't enough (the Data API would expose it as an RPC).
REVOKE ALL ON FUNCTION expire_stale_jobs(INT) FROM PUBLIC, anon, authenticated;

-- ── 4. The feed cursor (self-hosted installs) ────────────────
-- Where this install's "Import Jobak feed" workflow got to in jobak.net's
-- feed: the (updated_at, id) of the last job it imported. One row.
CREATE TABLE IF NOT EXISTS feed_cursor (
  id         INT PRIMARY KEY CHECK (id = 1),
  updated_at TIMESTAMPTZ,
  job_id     UUID
);
INSERT INTO feed_cursor (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE feed_cursor ENABLE ROW LEVEL SECURITY;
-- No policy on purpose: read and written only through the two functions below.

CREATE OR REPLACE FUNCTION get_feed_cursor()
RETURNS TABLE (updated_at TIMESTAMPTZ, job_id UUID)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT fc.updated_at, fc.job_id FROM public.feed_cursor fc WHERE fc.id = 1;
$$;

CREATE OR REPLACE FUNCTION set_feed_cursor(p_updated_at TIMESTAMPTZ, p_job_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  UPDATE public.feed_cursor SET updated_at = p_updated_at, job_id = p_job_id WHERE id = 1;
$$;

REVOKE ALL ON FUNCTION get_feed_cursor() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION set_feed_cursor(TIMESTAMPTZ, UUID) FROM PUBLIC, anon, authenticated;

-- ── 5. Sources ───────────────────────────────────────────────
-- jobs.workable.com, Workable's public job search (one search across every
-- company on Workable), distinct from `workable`, which reads one company's
-- board by its slug.
INSERT INTO sources (name, display_name, url)
VALUES ('workable_jobs', 'Workable Jobs', 'https://jobs.workable.com')
ON CONFLICT (name) DO NOTHING;

-- ── 6. What the collector may do ─────────────────────────────
GRANT SELECT, INSERT, UPDATE ON jobs TO jobak_collector;
GRANT INSERT ON collection_runs TO jobak_collector;
GRANT SELECT ON sources, regions TO jobak_collector;

GRANT EXECUTE ON FUNCTION collect_targets_public(INT)          TO jobak_collector;
GRANT EXECUTE ON FUNCTION collect_targets_private(INT)         TO jobak_collector;
GRANT EXECUTE ON FUNCTION expire_stale_jobs(INT)               TO jobak_collector;
GRANT EXECUTE ON FUNCTION get_feed_cursor()                    TO jobak_collector;
GRANT EXECUTE ON FUNCTION set_feed_cursor(TIMESTAMPTZ, UUID)   TO jobak_collector;

-- The tables have RLS on, so the grants need policies for this role.
DROP POLICY IF EXISTS "Collector reads jobs"    ON jobs;
DROP POLICY IF EXISTS "Collector adds jobs"     ON jobs;
DROP POLICY IF EXISTS "Collector updates jobs"  ON jobs;
DROP POLICY IF EXISTS "Collector logs runs"     ON collection_runs;
DROP POLICY IF EXISTS "Collector reads sources" ON sources;
DROP POLICY IF EXISTS "Collector reads regions" ON regions;

CREATE POLICY "Collector reads jobs"    ON jobs            FOR SELECT TO jobak_collector USING (true);
CREATE POLICY "Collector adds jobs"     ON jobs            FOR INSERT TO jobak_collector WITH CHECK (true);
CREATE POLICY "Collector updates jobs"  ON jobs            FOR UPDATE TO jobak_collector USING (true) WITH CHECK (true);
CREATE POLICY "Collector logs runs"     ON collection_runs FOR INSERT TO jobak_collector WITH CHECK (true);
CREATE POLICY "Collector reads sources" ON sources         FOR SELECT TO jobak_collector USING (true);
CREATE POLICY "Collector reads regions" ON regions         FOR SELECT TO jobak_collector USING (true);
