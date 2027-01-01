-- 039: one title rule for the dashboard, the scorer and the bell.
--
-- The dashboard matches titles in TypeScript
-- (src/backend/modules/job-search/domain/title-match.ts): every significant
-- word of the wanted title starts a word of the posting's, with "front end" /
-- "back end" / "full stack" folded, developer = engineer = programmer, and
-- iOS / Android counting as mobile. The scorer's candidates
-- (match_candidate_jobs, 012) and the bell (new_matching_jobs, 034) still
-- matched with ILIKE both ways, so a "Frontend Developer" showed on the
-- dashboard but was never scored or announced, while a posting titled just
-- "Engineer" counted as a "Backend Engineer".
--
-- job_title_matches is that rule in SQL; tests/support/title-match-cases.ts
-- holds it and the TypeScript rule to the same cases. Both functions use it,
-- and, like the dashboard, count a job with no workplace as on-site.
-- Safe to run again.

-- ── The title rule ──────────────────────────────────────────

-- Lowercase, anything but a-z and 0-9 as one space, then the folds.
CREATE OR REPLACE FUNCTION job_title_norm(p_value TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT regexp_replace(regexp_replace(regexp_replace(
           btrim(regexp_replace(lower(COALESCE(p_value, '')), '[^a-z0-9]+', ' ', 'g')),
           '\mfront end\M', 'frontend', 'g'),
           '\mback end\M', 'backend', 'g'),
           '\mfull ?stack\M', 'fullstack', 'g');
$$;

CREATE OR REPLACE FUNCTION job_title_matches(p_title TEXT, p_wanted TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT CASE
           WHEN n.target = '' THEN false
           WHEN strpos(n.title, n.target) > 0 THEN true
           ELSE COALESCE((
             SELECT bool_and(EXISTS (
                      SELECT 1
                        FROM unnest(CASE
                                      WHEN w IN ('engineer', 'developer', 'programmer')
                                        THEN ARRAY['engineer', 'developer', 'programmer']
                                      WHEN w = 'mobile' THEN ARRAY['mobile', 'ios', 'android']
                                      ELSE ARRAY[w]
                                    END) AS alike
                       -- Normalised text holds only a-z, 0-9 and spaces, so
                       -- this is a plain "starts a word" test.
                       WHERE n.title LIKE alike || '%' OR strpos(n.title, ' ' || alike) > 0))
               FROM regexp_split_to_table(n.target, ' ') AS w
              WHERE length(w) > 2
           ), false)
         END
    FROM (SELECT public.job_title_norm(p_title) AS title, public.job_title_norm(p_wanted) AS target) AS n;
$$;

-- ── The scorer's candidates (012) ───────────────────────────

CREATE OR REPLACE FUNCTION match_candidate_jobs(p_user_id UUID, p_limit INT DEFAULT 40)
RETURNS SETOF jobs
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  prefs       public.user_preferences%ROWTYPE;
  v_titles    TEXT[];
  v_countries TEXT[];
  v_worldwide BOOLEAN;
  v_worktypes TEXT[];
BEGIN
  SELECT * INTO prefs FROM public.user_preferences WHERE user_id = p_user_id;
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
  FROM public.jobs j
  WHERE j.is_active
    AND j.is_relevant
    AND (
      cardinality(v_titles) = 0
      OR EXISTS (SELECT 1 FROM unnest(v_titles) AS t WHERE public.job_title_matches(j.title, t))
    )
    AND (
      v_worldwide
      OR cardinality(v_countries) = 0
      OR j.job_type = 'remote'                    -- remote is location-agnostic
      OR j.region_id IS NULL                      -- unattributed: the dashboard keeps these too (012)
      OR EXISTS (
        SELECT 1 FROM public.regions r
        WHERE r.id = j.region_id AND r.country_code = ANY(v_countries)
      )
    )
    AND (
      cardinality(v_worktypes) = 0
      OR j.job_type = ANY(v_worktypes)
      OR (j.job_type IS NULL AND 'onsite' = ANY(v_worktypes))   -- no workplace counts as on-site
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.user_job_matches m
      WHERE m.user_id = p_user_id AND m.job_id = j.id AND m.scored_at IS NOT NULL
    )
  ORDER BY j.posted_at_source DESC NULLS LAST, j.scraped_at DESC
  LIMIT p_limit;
END;
$$;

REVOKE ALL ON FUNCTION match_candidate_jobs(UUID, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION match_candidate_jobs(UUID, INT) TO service_role;

-- ── The bell (034) ──────────────────────────────────────────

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

  SELECT COALESCE(array_agg(CASE WHEN w = 'on-site' THEN 'onsite' ELSE w END), '{}')
    INTO v_worktypes
    FROM unnest(COALESCE(prefs.work_preference, '{}')) AS w;

  -- match_candidate_jobs' filter, line for line, for jobs first seen after
  -- p_since and not yet in the member's matches.
  RETURN QUERY
  SELECT j.*
  FROM jobs j
  WHERE j.is_active
    AND j.is_relevant
    AND j.created_at > p_since
    AND (
      cardinality(v_titles) = 0
      OR EXISTS (SELECT 1 FROM unnest(v_titles) AS t WHERE job_title_matches(j.title, t))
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
    AND (
      cardinality(v_worktypes) = 0
      OR j.job_type = ANY(v_worktypes)
      OR (j.job_type IS NULL AND 'onsite' = ANY(v_worktypes))
    )
    AND NOT EXISTS (
      SELECT 1 FROM user_job_matches m
      WHERE m.user_id = p_user_id AND m.job_id = j.id
    )
  ORDER BY j.created_at DESC, j.id;
END;
$$;

REVOKE ALL ON FUNCTION new_matching_jobs(UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

