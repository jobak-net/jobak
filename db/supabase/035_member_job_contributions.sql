-- ============================================================
-- Jobak — member job contributions
-- Applied in order by the migration runner (pnpm db:migrate). Safe to re-run.
-- ============================================================
--
-- Jobs a member finds on Find jobs elsewhere go into the shared pool, marked
-- as theirs, so every signed-in member sees them and the public board doesn't
-- (spec: docs/technical/design-records/specs/2026-12-31-member-job-contributions.md).
--
--   jobs.origin          'collector' (Jobak's own collectors, the default for
--                        every existing row) or 'member'
--   jobs.contributed_by  the member who sent a member job; kept only to remove
--                        abuse, never shown. Deleting the account keeps the job.
--   jobs.dedupe_key      title and company, normalised, computed by the
--                        database, so the same job listed on several sites
--                        goes in once
--   job_dedupe_key()     that normalisation, also used by the contributions
--                        insert to compare an incoming job
--
-- Additive only: production's older code shares this database. Adding a
-- stored generated column rewrites `jobs` once (a few seconds at its size).

-- ── job_dedupe_key ───────────────────────────────────────────
-- Lower-cased; spaces and ASCII punctuation removed (letters in any script are
-- kept, so two Arabic titles don't collapse into one empty key); and in the
-- company only, the common suffixes dropped: "Rawaj Inc." = "RAWAJ".
-- Immutable functions only (lower, regexp_replace), so it can back a
-- generated column on plain Postgres.
CREATE OR REPLACE FUNCTION job_dedupe_key(p_title TEXT, p_company TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT regexp_replace(lower(coalesce(p_title, '')), '[[:space:][:punct:]]+', '', 'g')
      || '|'
      || regexp_replace(
           regexp_replace(lower(coalesce(p_company, '')), '\m(inc|llc|ltd|gmbh|group|company|co)\M', ' ', 'g'),
           '[[:space:][:punct:]]+', '', 'g')
$$;

-- ── jobs: origin, contributor, duplicate key ─────────────────
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'collector';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_origin_check') THEN
    ALTER TABLE jobs ADD CONSTRAINT jobs_origin_check CHECK (origin IN ('collector', 'member'));
  END IF;
END $$;

ALTER TABLE jobs ADD COLUMN IF NOT EXISTS contributed_by UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE jobs ADD COLUMN IF NOT EXISTS dedupe_key TEXT
  GENERATED ALWAYS AS (job_dedupe_key(title, company)) STORED;

-- The contributions insert asks "is this job already open in this country?".
CREATE INDEX IF NOT EXISTS idx_jobs_dedupe ON jobs (dedupe_key, country_code) WHERE is_active;

-- The public board: collected, open jobs, newest first. Signed-out visitors
-- are most of its traffic.
CREATE INDEX IF NOT EXISTS idx_jobs_board_public ON jobs (created_at DESC)
  WHERE is_active AND is_relevant AND origin = 'collector';

-- Removing a member's contributions (docs/technical/operations/) looks them up by member.
CREATE INDEX IF NOT EXISTS idx_jobs_contributed_by ON jobs (contributed_by) WHERE contributed_by IS NOT NULL;

-- ── LinkedIn picks: collected jobs only ──────────────────────
-- Same as 022, plus `origin = 'collector'`: a member's find stays inside
-- Jobak until a collector finds it too.
CREATE OR REPLACE FUNCTION next_linkedin_posts(
  p_batch        INT DEFAULT 1,
  p_max_age_days INT DEFAULT 14
)
RETURNS SETOF jobs
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c_max_examined CONSTANT INT := 200;
  v_titles     TEXT[];
  v_count      INT;
  v_limit      INT;
  v_position   INT;
  v_found      INT := 0;
  v_examined   INT := 0;
  v_title      TEXT;
  v_job        jobs%ROWTYPE;
  v_posted_ids UUID[] := '{}';
BEGIN
  SELECT COALESCE(array_agg(title ORDER BY field_value, sort_order), '{}')
    INTO v_titles
    FROM job_titles;

  v_count := cardinality(v_titles);
  IF v_count = 0 THEN RETURN; END IF;
  v_limit := LEAST(v_count, c_max_examined);

  SELECT position INTO v_position FROM linkedin_post_cursor WHERE id = 1 FOR UPDATE;
  v_position := COALESCE(v_position, 0);

  WHILE v_found < p_batch AND v_examined < v_limit LOOP
    v_title := v_titles[(v_position % v_count) + 1];
    v_position := v_position + 1;
    v_examined := v_examined + 1;

    SELECT j.* INTO v_job
    FROM jobs j
    WHERE j.is_active
      AND j.is_relevant
      AND j.origin = 'collector'
      AND NOT j.is_linkedin_posted
      AND j.id <> ALL(v_posted_ids)
      AND j.created_at > NOW() - make_interval(days => p_max_age_days)
      AND (j.title ILIKE '%' || v_title || '%' OR v_title ILIKE '%' || j.title || '%')
    ORDER BY j.created_at DESC, j.posted_at_source DESC NULLS LAST
    LIMIT 1;

    IF FOUND THEN
      v_posted_ids := v_posted_ids || v_job.id;
      v_found := v_found + 1;
      RETURN NEXT v_job;
    END IF;
  END LOOP;

  UPDATE linkedin_post_cursor
  SET position = v_position % v_count, updated_at = NOW()
  WHERE id = 1;

  RETURN;
END;
$$;

-- As 028 left it: only the service role, never the browser roles.
REVOKE ALL ON FUNCTION next_linkedin_posts(INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION next_linkedin_posts(INT, INT) TO service_role;
