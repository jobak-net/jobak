-- 036: find a member's removed jobs by their duplicate key.
--
-- A member job taken out of the pool is closed and marked not relevant
-- (docs/technical/operations/member-contributions.md). The contributions
-- insert now also counts those rows as duplicates for the member who sent
-- them, in any country, so they can't send a removed job back in under
-- another link or place. Other members are only blocked from its exact link.
-- `idx_jobs_dedupe` (035) only covers open jobs; this one covers the removed
-- member rows, which stay few.

CREATE INDEX IF NOT EXISTS idx_jobs_dedupe_removed_member
    ON jobs (contributed_by, dedupe_key)
 WHERE origin = 'member' AND NOT is_relevant;
