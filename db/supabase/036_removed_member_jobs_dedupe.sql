-- 036: find removed member jobs by their duplicate key.
--
-- A member job taken out of the pool is closed and marked not relevant
-- (docs/technical/operations/member-contributions.md). The contributions
-- insert now also counts those rows as duplicates, so a removed job can't be
-- sent back in under another link. `idx_jobs_dedupe` (035) only covers open
-- jobs; this one covers the removed member rows, which stay few.

CREATE INDEX IF NOT EXISTS idx_jobs_dedupe_removed_member
    ON jobs (dedupe_key, country_code)
 WHERE origin = 'member' AND NOT is_relevant;
