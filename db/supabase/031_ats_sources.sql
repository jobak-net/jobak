-- ============================================================
-- Jobak — Lever and SmartRecruiters sources
-- Applied in order by the migration runner (pnpm db:migrate). Safe to re-run.
-- ============================================================
--
-- The scraper reads two more company-board systems, `lever` and
-- `smartrecruiters`. n8n resolves each job's `source_key` to `sources.id` by
-- name, so a key without a row here stores its jobs with no source.

INSERT INTO sources (name, display_name, url)
VALUES
  ('lever',           'Lever boards',                  'https://jobs.lever.co'),
  ('smartrecruiters', 'SmartRecruiters careers pages', 'https://careers.smartrecruiters.com')
ON CONFLICT (name) DO NOTHING;
