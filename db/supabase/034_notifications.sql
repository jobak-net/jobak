-- ============================================================
-- Jobak — in-app notifications: new matching jobs
-- Applied in order by the migration runner (pnpm db:migrate). Safe to re-run.
-- ============================================================
--
-- The dashboard bell tells a member how many jobs matching them arrived since
-- they last opened it. Nothing is written when jobs arrive: the count is
-- worked out when the bell asks (spec:
-- docs/technical/design-records/specs/2026-12-31-in-app-notifications.md).
--
--   notification_settings   one row per member: the "New matching jobs"
--                           switch and the last time they opened the bell
--   new_matching_jobs()     the jobs that match a member and were first
--                           seen after a given time
--
-- Additive only: production's older code shares this database.

CREATE TABLE IF NOT EXISTS notification_settings (
  user_id      UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  -- Settings → Notifications → "New matching jobs".
  new_matches  BOOLEAN NOT NULL DEFAULT true,
  -- The last time the member opened the bell; NULL until the dashboard first
  -- asks, which sets it to that moment, so a first visit counts from there.
  seen_at      TIMESTAMPTZ,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Same lockdown as users (014) and user_cvs (025): reachable only over the
-- app's own connection.
ALTER TABLE notification_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON notification_settings FROM anon, authenticated;

-- The bell asks "what arrived after this time?" every few minutes per open
-- dashboard. 009's created_at index only covers the LinkedIn queue's
-- unposted jobs, so this is the one that answers it.
CREATE INDEX IF NOT EXISTS idx_jobs_created_at ON jobs (created_at DESC);

-- ── new_matching_jobs ────────────────────────────────────────
-- The twin of match_candidate_jobs (012): the same preference parsing and the
-- same filter (titles both ways, geography, work type, active and relevant),
-- so the bell never disagrees with Job matches about what "matching" means.
-- Change one, change both; tests/integration/database/notifications.test.ts
-- holds them to the same answer.
--
-- It differs in three ways: only jobs first seen (created_at) after p_since,
-- none the member already has a row for in user_job_matches (scored or
-- bookmarked), and no limit, newest first: the caller counts and pages.
--
-- Not SECURITY DEFINER: the app calls it over its own connection.
CREATE OR REPLACE FUNCTION new_matching_jobs(p_user_id UUID, p_since TIMESTAMPTZ)
RETURNS SETOF jobs
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  prefs       user_preferences%ROWTYPE;
  v_titles    TEXT[];
  v_countries TEXT[];
  v_worldwide BOOLEAN;
  v_worktypes TEXT[];
BEGIN
  SELECT * INTO prefs FROM user_preferences WHERE user_id = p_user_id;
  IF NOT FOUND THEN RETURN; END IF;

  v_titles    := COALESCE(prefs.job_titles, '{}');
  v_worldwide := COALESCE((prefs.location->>'worldwide')::BOOLEAN, TRUE);

  SELECT COALESCE(array_agg(value), '{}') INTO v_countries
    FROM jsonb_array_elements_text(COALESCE(prefs.location->'countries', '[]'::jsonb)) AS value;

  -- onboarding says 'on-site'; the jobs table says 'onsite'.
  SELECT COALESCE(array_agg(CASE WHEN w = 'on-site' THEN 'onsite' ELSE w END), '{}')
    INTO v_worktypes
    FROM unnest(COALESCE(prefs.work_preference, '{}')) AS w;

  RETURN QUERY
  SELECT j.*
  FROM jobs j
  WHERE j.is_active
    AND j.is_relevant
    AND j.created_at > p_since
    AND (
      cardinality(v_titles) = 0
      OR EXISTS (
        SELECT 1 FROM unnest(v_titles) AS t
        WHERE j.title ILIKE '%' || t || '%' OR t ILIKE '%' || j.title || '%'
      )
    )
    AND (
      v_worldwide
      OR cardinality(v_countries) = 0
      OR j.job_type = 'remote'
      OR j.region_id IS NULL
      OR EXISTS (
        SELECT 1 FROM regions r
        WHERE r.id = j.region_id AND r.country_code = ANY(v_countries)
      )
    )
    AND (cardinality(v_worktypes) = 0 OR j.job_type = ANY(v_worktypes))
    AND NOT EXISTS (
      SELECT 1 FROM user_job_matches m
      WHERE m.user_id = p_user_id AND m.job_id = j.id
    )
  ORDER BY j.created_at DESC, j.id;
END;
$$;

REVOKE ALL ON FUNCTION new_matching_jobs(UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- ── Verify ───────────────────────────────────────────────────
--   SELECT count(*) FROM notification_settings;                         -- 0 on a fresh install
--   SELECT count(*) FROM new_matching_jobs('<user id>', now() - interval '1 day');
--
-- The browser roles cannot read the settings:
--   SET ROLE anon; SELECT * FROM notification_settings;                 -- must fail
