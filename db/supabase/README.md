# Supabase migrations

Applied in order by `pnpm db:migrate` (choose "Supabase"). Each file's header
comment explains what it does and why; this table is just the map.

| File | Purpose |
| --- | --- |
| `000_migrations_table.sql` | Creates `_migrations`, which tracks applied schema/feature files. |
| `000_seed_migrations_table.sql` | Creates `_seed_migrations`, which tracks applied seed files separately. |
| `001_initial_schema.sql` | Base schema: sources, regions, jobs, users, preferences. |
| `002_seed_sources.sql` | Every collector source the scraper can attribute a job to. |
| `003_seed_regions.sql` | The Arab League markets Jobak serves. Generated from `src/frontend/lib/configs/countries.ts`. |
| `004_job_catalogue.sql` | The controlled job-title vocabulary used by onboarding and the collector. |
| `005_phase2_schema.sql` | Search request queue for async onboarding/dashboard search. |
| `006_companies.sql` | Company enrichment cache (`companies` table + `jobs.company_id`). |
| `007_collect_targets_rpc.sql` | DB functions the collectors call instead of round-tripping through the app. |
| `008_apify_marketplace.sql` | `user_preferences.apify_actors` — which Apify actors a user has enabled. |
| `009_public_jobs.sql` | Public `/jobs/{slug}` pages and the LinkedIn posting queue/cursor. |
| `010_public_profiles.sql` | Opt-in public talent directory. **Read its header before changing anything** — it's the one table intentionally exposed to anonymous reads. |
| `011_feedback.sql` | Public feedback form table. Insert-only, no anonymous read policy. |
| `012_fix_matching.sql` | Repairs `match_candidate_jobs` (PGRST202) and its scoring columns. |
| `013_repair_job_data.sql` | One-off data repair for rows written by two historical mapping bugs. Run the SELECTs first. |
| `014_custom_auth.sql` | Moved identity off Supabase Auth into `users` / `sessions` / `auth_tokens`. Superseded by 017. |
| `015_rate_limits.sql` | Postgres-backed rate limiting shared across instances. |
| `016_waitlist.sql` | The launch waitlist. |
| `017_clerk_auth.sql` | Hands identity to Clerk: drops sessions, tokens and passwords; `users` keeps its UUID and gains `external_id`. **Destructive — deletes every existing user.** |
| `018_converge_users_identity.sql` | Removes the leftovers of an unrecorded `017_external_identity.sql` (`external_provider`, its CHECK and index) and makes `external_id` NOT NULL. No-op on a fresh database. |
| `019_referrals.sql` | Referrals: `users.referral_code` (derived from the id) and the `referrals` table linking referrer to referred. |
| `020_onboarding_preferences.sql` | `onboarding_completed` becomes NOT NULL; the location shape and "worldwide means remote only" rules become CHECK constraints. |
| `021_fix_location_shape_check.sql` | Fixes 020's location shape check, which let a value with missing keys through (NULL passes a CHECK). |
| `022_job_title_catalogue.sql` | The catalogue grows past tech: 16 more fields, `source` / `onet_code` on `job_titles`, one spelling per title (unique on `lower(title)`), a trigram index for search, and a 200-title ceiling per `next_linkedin_posts` call. |
| `023_seed_onet_job_titles.sql` | ~7,600 titles from O*NET 31.0 (CC BY 4.0). **Generated** by `scripts/job-titles/generate-onet-seed.ts`; regenerate as a new seed file for a new O*NET release instead of editing it. |
| `024_ai_models.sql` | `user_preferences.ai_models`: the AI model each user picked, per provider (`{ provider: modelId }`, no entry = the default). Shape checked here; ids checked by the API. |
| `025_applicant_cvs.sql` | `user_preferences.applicant_name` (the name on applications, kept apart from the Clerk-synced `users.full_name`) and `user_cvs`: the user's CVs as text, the 5 most recently used, one copy per text (hash). RLS on, browser roles revoked. |
| `032_application_stages.sql` | `user_job_matches.application_stage` (applied / interviewing / offer / closed, or NULL for saved) and `stage_changed_at`, for the applications tracker; a partial index on the board's rows. |
| `033_titles_and_seniorities.sql` | Forward Deployed Engineer and AI Automation Engineer under Software Engineering; `user_preferences.seniorities` (several levels, empty = any), backfilled from `seniority`, which stays in step for code that still reads it until a later migration drops it. |
| `034_notifications.sql` | In-app notifications: `notification_settings` (the "New matching jobs" switch and when the member last opened the bell, browser roles locked out) and `new_matching_jobs(user, since)`, the twin of `match_candidate_jobs` for jobs first seen after a time and not yet in the member's matches, with a plain `jobs(created_at)` index for it. |
| `038_member_jobs_remote_workplace.sql` | Data only: member jobs with no workplace that came from a remote-only board (Himalayas, Remote OK, We Work Remotely, by link), say Remote / Worldwide / Anywhere, or are Wellfound jobs with no place are marked `remote`, so remote-only members see them. Safe to run again. |
| `039_shared_title_match.sql` | `job_title_matches(title, wanted)`: the dashboard's title rule in SQL (developer = engineer, front end / back end / full stack folded, iOS / Android count as mobile, words match from the start of a word). `match_candidate_jobs` (the scorer) and `new_matching_jobs` (the bell) use it, and count a job with no workplace as on-site. Safe to run again. |

## Requirements

`SUPABASE_DB_URL` must be set in `.env` — the Postgres connection string from
your Supabase project's **Database > Connection string** settings, not the
API URL/anon key used by the app itself.

## Adding a migration

New file: `db/supabase/026_your_change.sql`. Follow the existing header
comment style (what it does, and why — not just what SQL follows). Never
edit a file that has already run anywhere; add a new numbered one instead.

Put `seed` in the filename (e.g. `024_seed_something.sql`) if it's seed data
rather than a schema/feature change — the runner records it in
`_seed_migrations` instead of `_migrations` so seed history can be checked on
its own.

**It must also apply on a plain Postgres.** Self-hosted Jobak runs these same
files after [`db/postgres/000_supabase_compat.sql`](../postgres/README.md), so a
migration may use only what that file provides beyond plain Postgres 17 (the
`anon` / `authenticated` / `service_role` roles, `auth.users`, `auth.uid()`, the
`extensions` schema). Guard anything else the way `022_job_title_catalogue.sql`
guards `extensions`. `pnpm test:integration` builds a fresh database from every
file, so a migration that only works on Supabase fails it (needs
`pnpm db:test:up` first; see [Testing](../../docs/technical/operations/testing.md)).
