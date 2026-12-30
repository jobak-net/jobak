-- ============================================================
-- Jobak — newer Software Engineering titles, and several seniority levels
-- Applied in order by the migration runner (pnpm db:migrate). Safe to re-run.
-- Spec: docs/technical/design-records/specs/2026-12-31-titles-and-seniorities.md
-- ============================================================

-- Titles members looked for under Software Engineering and found nowhere.
-- (AI Engineer, DevOps Engineer, Platform Engineer and Site Reliability
-- Engineer exist already, under AI / ML and DevOps: a title has one field,
-- 022, and the title search covers every field.)
INSERT INTO job_titles (field_value, title, sort_order) VALUES
  ('software-engineering', 'Forward Deployed Engineer', 13),
  ('software-engineering', 'AI Automation Engineer', 14)
ON CONFLICT (lower(title)) DO NOTHING;

-- Several levels instead of one: empty means any level. The single
-- `seniority` column stays, because staging and production share this
-- database and the code from before still reads and writes it. The app keeps
-- both in step (`storedSeniorities` in the preferences module); a later
-- migration drops `seniority` once every deployment has the new code.
ALTER TABLE user_preferences
  ADD COLUMN IF NOT EXISTS seniorities TEXT[] NOT NULL DEFAULT '{}';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_preferences_seniorities_check'
  ) THEN
    ALTER TABLE user_preferences
      ADD CONSTRAINT user_preferences_seniorities_check
      CHECK (seniorities <@ ARRAY['entry', 'mid', 'senior', 'lead']::TEXT[]);
  END IF;
END $$;

-- Each member's one level becomes a list of one. Only rows not yet carrying a
-- list, so re-running never undoes a choice made since.
UPDATE user_preferences
   SET seniorities = ARRAY[seniority]
 WHERE seniority IS NOT NULL
   AND seniorities = '{}';
