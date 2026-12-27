-- ============================================================
-- Jobak — what each source found, and the collection alert
-- Applied in order by the migration runner (pnpm db:migrate). Safe to re-run.
-- ============================================================
--
-- A broken collector shows in `collection_runs`: a run with `ok = false`, no
-- runs at all, or a source that used to find jobs and stopped (a board that
-- changed its pages fails silently, with a count of 0). Nothing watched for it.
--
-- n8n's alert workflow (jobak-scraper `n8n/alert.json`) now calls
-- `collection_alert()` every hour, as `jobak_collector`, and sends what it
-- returns to Telegram. The checks live here, where they are tested
-- (tests/integration/database/collection-alert.test.ts), not in the workflow.
--
-- Guide: docs/technical/features/job-pipeline.md#alerts

-- ── 1. Each source's outcome, per run ────────────────────────
-- The scraper reports every source it asked (`meta.sources`); the collect
-- workflows used to keep only the names of the failing ones, in `detail`.
-- [{ "source": "remotive", "ok": true, "count": 12 }, …]; null on older rows
-- and on runs whose scrape call failed outright.
ALTER TABLE collection_runs ADD COLUMN IF NOT EXISTS sources JSONB;

-- ── 2. The collector may read the run log ────────────────────
-- Run logs hold search terms, collector names, counts and error text: nothing
-- about members beyond the job titles `collect_targets_private` already gives
-- the same role.
GRANT SELECT ON collection_runs TO jobak_collector;

DROP POLICY IF EXISTS "Collector reads runs" ON collection_runs;
CREATE POLICY "Collector reads runs" ON collection_runs FOR SELECT TO jobak_collector USING (true);

-- ── 3. The alert ─────────────────────────────────────────────
-- The message to send, or NULL when there is nothing to say. Three checks:
--
--   1. runs that failed in the hour before `p_now`. An hourly schedule reports
--      each failure once;
--   2. no public or private collection run in 6 hours, or runs that found no
--      jobs at all. Repeats every hour until it is fixed: the pipeline is down;
--   3. in the 08:00 UTC hour only: sources that found jobs in the 6 days before
--      the last 24 hours and none since. A source that never finds anything
--      (one needing a relay that isn't set up) is left out, so it isn't
--      reported every day.
--
-- SECURITY INVOKER: it reads with the caller's rights, so the collector's
-- SELECT above is what lets it run.
CREATE OR REPLACE FUNCTION collection_alert(p_now TIMESTAMPTZ DEFAULT now())
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_failed   TEXT;
  v_failures INT;
  v_runs     INT;
  v_found    BIGINT;
  v_dropped  TEXT;
  v_parts    TEXT[] := '{}';
BEGIN
  -- 1. Failed runs in the last hour.
  SELECT count(*),
         string_agg(format('• %s «%s»: %s', r.collector, COALESCE(r.term, '—'), COALESCE(r.detail, 'no detail')), E'\n' ORDER BY r.ran_at)
           FILTER (WHERE r.n <= 10)
    INTO v_failures, v_failed
    FROM (
      SELECT cr.*, row_number() OVER (ORDER BY cr.ran_at) AS n
        FROM public.collection_runs cr
       WHERE NOT cr.ok AND cr.ran_at > p_now - interval '1 hour' AND cr.ran_at <= p_now
    ) r;

  IF v_failures > 0 THEN
    v_parts := v_parts || (
      format('%s run(s) failed in the last hour:', v_failures) || E'\n' || v_failed ||
      CASE WHEN v_failures > 10 THEN format(E'\n…and %s more', v_failures - 10) ELSE '' END
    );
  END IF;

  -- 2. Quiet: nothing ran, or nothing was found.
  SELECT count(*), COALESCE(sum(cr.found), 0)
    INTO v_runs, v_found
    FROM public.collection_runs cr
   WHERE cr.collector IN ('public', 'private')
     AND cr.ran_at > p_now - interval '6 hours' AND cr.ran_at <= p_now;

  IF v_runs = 0 THEN
    v_parts := v_parts || 'No collection run in the last 6 hours. Is the n8n Space asleep, or are the collect workflows inactive?'::TEXT;
  ELSIF v_found = 0 THEN
    v_parts := v_parts || format('The %s collection run(s) in the last 6 hours found no jobs at all. Check the scraper.', v_runs);
  END IF;

  -- 3. Once a day: sources that stopped finding jobs.
  IF extract(hour FROM p_now AT TIME ZONE 'UTC') = 8 THEN
    WITH reported AS (
      SELECT s->>'source' AS source,
             COALESCE((s->>'count')::INT, 0) AS source_found,
             cr.ran_at
        FROM public.collection_runs cr
        CROSS JOIN LATERAL jsonb_array_elements(cr.sources) AS s
       WHERE jsonb_typeof(cr.sources) = 'array'
         AND cr.ran_at > p_now - interval '7 days' AND cr.ran_at <= p_now
    )
    SELECT string_agg(source, ', ' ORDER BY source)
      INTO v_dropped
      FROM (
        SELECT source
          FROM reported
         GROUP BY source
        HAVING sum(source_found) FILTER (WHERE ran_at <= p_now - interval '24 hours') > 0
           AND count(*) FILTER (WHERE ran_at > p_now - interval '24 hours') > 0
           AND COALESCE(sum(source_found) FILTER (WHERE ran_at > p_now - interval '24 hours'), 0) = 0
      ) dropped;

    IF v_dropped IS NOT NULL THEN
      v_parts := v_parts || format('Found jobs earlier this week, none in the last 24 hours: %s.', v_dropped);
    END IF;
  END IF;

  IF cardinality(v_parts) = 0 THEN
    RETURN NULL;
  END IF;
  RETURN 'Jobak collection alert' || E'\n\n' || array_to_string(v_parts, E'\n\n');
END;
$$;

REVOKE ALL ON FUNCTION collection_alert(TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION collection_alert(TIMESTAMPTZ) TO jobak_collector;
