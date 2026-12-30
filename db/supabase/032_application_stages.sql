-- ============================================================
-- Jobak — application stages
-- Applied in order by the migration runner (pnpm db:migrate). Safe to re-run.
-- ============================================================
--
-- The applications tracker follows a member's jobs from saved to an answer.
-- Saved is a bookmark with no stage; the other four stages are stored here:
--
--   application_stage   applied | interviewing | offer | closed, or NULL
--   stage_changed_at    the last time the card moved
--
-- `is_applied` follows the stage (true once one is set) and `applied_at`
-- keeps the first time it was set; the API writes all of them together.
-- Existing rows keep a NULL stage: nothing was tracked before this.

ALTER TABLE user_job_matches ADD COLUMN IF NOT EXISTS application_stage TEXT;
ALTER TABLE user_job_matches ADD COLUMN IF NOT EXISTS stage_changed_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_job_matches_application_stage_check'
  ) THEN
    ALTER TABLE user_job_matches
      ADD CONSTRAINT user_job_matches_application_stage_check
      CHECK (application_stage IN ('applied', 'interviewing', 'offer', 'closed'));
  END IF;
END $$;

-- The board reads one member's bookmarked or tracked rows.
CREATE INDEX IF NOT EXISTS idx_user_job_matches_board
  ON user_job_matches (user_id)
  WHERE is_bookmarked OR application_stage IS NOT NULL;
