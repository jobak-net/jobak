# New Software Engineering titles, and several seniority levels

Approved by the owner on 2026-12-31 ("yes start the titles and seniority branch").

## Why

- A member looking for "Forward Deployed Engineer" or "AI Automation Engineer" under Software Engineering found nothing: the field's 12 titles date from 2025, and "AI Engineer" only exists under AI / ML.
- A member open to both Entry level and Mid level could pick only one. With a single level, the scoring model rated a Senior role 78 for a Mid member.

## What changes

1. **Titles.** Migration `033` adds Forward Deployed Engineer and AI Automation Engineer to `software-engineering` (sort order 13 and 14), and a field now shows 14 suggested titles instead of 12, so both appear as chips without pushing any out. AI Engineer, DevOps Engineer, Platform Engineer and Site Reliability Engineer already exist, under AI / ML and DevOps: a title belongs to one field (022), and the title search covers every field. The public collector cycles through the new titles like the others.
2. **Seniorities.** `JobPreferences.seniority: Seniority | null` becomes `seniorities: Seniority[]` (empty means "any level"), kept in the order of `SENIORITIES`.
   - Onboarding's details step and the Preferences page: the level chips toggle; "Any level" clears them.
   - Scoring: the profile line reads `Seniority: entry, mid (any of these)`, and the prompt says a job clearly outside those levels scores lower.
   - HR email: `Level: entry or mid`. The cover letter still doesn't send it (see `features/cover-letter.md`).
   - MCP `get_job_preferences` returns the list.

## The shared database

Staging and production use one database, and production runs the old code until `main` is merged. So migration `033` **adds** `user_preferences.seniorities TEXT[]` (backfilled from `seniority`) and keeps `seniority`:

- the new code writes both: the list, and `seniority` = the first level of the list (null when empty), so old code still reads a sensible value;
- the new code reads the list, unless `seniority` was changed by old code since: a `seniority` that isn't in the list wins, alone (`storedSeniorities`);
- the `public_talent` view keeps reading `seniority` until the talent directory work changes it;
- a later migration drops `seniority` once `main` has this code.

## Approaches considered

- **Change the column's type in place** (`seniority TEXT` → `TEXT[]`): simplest, but breaks production's old code the moment the migration runs on the shared database. Rejected.
- **New column plus the old one kept in step** (chosen): one extra column for a while, no breakage in either direction.
