# Database interaction

Jobak uses one Postgres database (Supabase), reached directly with `pg` over a pooled connection: no ORM, no Supabase client library. Every query is hand-written, parameterised SQL inside a repository class. The schema is the numbered migrations in `db/supabase/` (`001`–`030` today), applied by `pnpm db:migrate` (`scripts/db/migration.ts`).

**Related:** [Data flow](../system/data-flow.md) · [Function call chains](call-chains.md) · [Error handling](../system/error-handling.md) · [Back to overview](../README.md)

---

## G1. Which modules touch which tables

**What it shows:** every path from a use case to a table, verified by the SQL text in each repository. **Starts:** the backend modules. **Ends:** the tables.

Only repositories (and the rate-limit store) import `@/backend/shared/database`, which exports three helpers: `query`, `queryOne` and `transaction`. Use cases never see SQL.

<!-- diagram: db-module-tables -->
```mermaid
flowchart LR
    subgraph mods["Repositories (src/backend/modules/*/infrastructure)"]
        auth["auth · PgUserRepository"]:::db
        prefs["preferences · PgPreferencesRepository"]:::db
        ai["integrations · PgAiSettingsRepository"]:::db
        app["applicant · PgApplicantRepository"]:::db
        search["job-search · PgJobPoolRepository<br/>PgSearchStatsRepository · PgBookmarkRepository"]:::db
        board["job-board · PgJobBoardRepository"]:::db
        cat["job-catalogue · PgJobCatalogueRepository"]:::db
        refs["referrals · PgReferralRepository"]:::db
        fb["feedback · PgFeedbackRepository"]:::db
        tal["talent · PgPublicTalentRepository"]:::db
        notif["notifications · PgNotificationRepository"]:::db
        rl["shared/rate-limit · PgRateLimitStore"]:::infra
    end
    helpers["query · queryOne · transaction<br/><i>src/backend/shared/database/client.ts</i><br/>getPool() — globalThis, max 10, TLS via ssl.ts"]:::infra

    users[("users")]:::db
    up[("user_preferences")]:::db
    cvs[("user_cvs")]:::db
    jobs[("jobs")]:::db
    ujm[("user_job_matches")]:::db
    regions[("regions")]:::db
    sources[("sources")]:::db
    companies[("companies")]:::db
    jf[("job_fields")]:::db
    jt[("job_titles")]:::db
    rf[("referrals")]:::db
    fbt[("feedback")]:::db
    pt[("public_talent (view)")]:::db
    ns[("notification_settings")]:::db
    rlt[("rate_limits via consume_rate_limit()")]:::db

    mods --> helpers
    auth --> users
    prefs --> up
    ai --> up
    app --> up
    app --> cvs
    search --> jobs
    search --> ujm
    search --> regions
    search --> sources
    board --> jobs
    board --> companies
    board --> sources
    board --> regions
    cat --> jf
    cat --> jt
    refs --> rf
    refs --> users
    fb --> fbt
    tal --> pt
    notif --> ns
    notif --> jobs
    rl --> rlt

    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

| Repository | File | Reads | Writes |
|---|---|---|---|
| `PgUserRepository` | `auth/infrastructure/repositories/user.repository.ts` | `users` by `external_id` | upsert `ON CONFLICT (external_id)`, delete |
| `PgPreferencesRepository` | `preferences/infrastructure/pg-preferences.repository.ts` | `user_preferences` | upsert `ON CONFLICT (user_id)` |
| `PgAiSettingsRepository` | `integrations/ai/infrastructure/pg-ai-settings.repository.ts` | AI columns of `user_preferences` | `UPDATE` only: JSONB key-by-key merges |
| `PgApplicantRepository` | `applicant/infrastructure/pg-applicant.repository.ts` | `user_preferences.applicant_name`, `user_cvs` | name `UPDATE`; CV insert + trim **in a transaction**; delete |
| `PgJobPoolRepository` | `job-search/infrastructure/pg-job-pool.repository.ts` | `jobs` ⨝ `sources`, `regions`; `user_job_matches` | — |
| `PgSearchStatsRepository` | `job-search/infrastructure/pg-search-stats.repository.ts` | counts over `jobs`, `sources`, `regions` (mirrors `match_candidate_jobs` filters) | — |
| `PgBookmarkRepository` | `job-search/infrastructure/pg-bookmark.repository.ts` | — | `user_job_matches` upsert `is_bookmarked` |
| `PgApplicationRepository` | `applications/infrastructure/pg-application.repository.ts` | `user_job_matches` ⨝ `jobs` (active or not) | `user_job_matches` upsert `application_stage`, `is_applied`, `applied_at`, `stage_changed_at` (and `is_bookmarked` for Saved / removal) |
| `PgMatchScoringRepository` | `job-search/infrastructure/pg-match-scoring.repository.ts` | `match_candidate_jobs()` | `user_job_matches` multi-row upsert of scores (never `is_bookmarked` / `is_applied`) |
| `PgJobBoardRepository` | `job-board/infrastructure/pg-job-board.repository.ts` | `jobs` ⨝ `companies`, `sources`, `regions` (active, relevant, with slug; `origin = 'member'` only signed in); the feed: collected jobs by `(updated_at, id)` ⨝ `sources`, `regions` | — |
| `PgJobContributionsRepository` | `job-contributions/infrastructure/pg-job-contributions.repository.ts` | `regions`, `sources` (ids by code and name); open `jobs` by `dedupe_key` + `country_code`, and the sender's own removed jobs by `dedupe_key` | `jobs` insert `origin = 'member'`, one statement per job **in a transaction**; `ON CONFLICT (apply_url)` refreshes member rows only |
| `PgJobCatalogueRepository` | `job-catalogue/infrastructure/pg-job-catalogue.repository.ts` | `job_fields`, `job_titles` (trigram search) | — |
| `PgReferralRepository` | `referrals/infrastructure/referral.repository.ts` | `referrals` ⨝ `users` | `INSERT … SELECT … ON CONFLICT (referred_id) DO NOTHING` |
| `PgFeedbackRepository` | `feedback/infrastructure/pg-feedback.repository.ts` | — | `feedback` insert |
| `PgPublicTalentRepository` | `talent/infrastructure/pg-public-talent.repository.ts` | `public_talent` view | — |
| `PgNotificationRepository` | `notifications/infrastructure/pg-notification.repository.ts` | `notification_settings`; `new_matching_jobs()` (count and newest) | `notification_settings` upsert `new_matches`, `seen_at` |
| `PgRateLimitStore` | `backend/shared/rate-limit/pg-rate-limit.store.ts` | — | `consume_rate_limit()`, `sweep_rate_limits()` |

---

## G2. Tables and relationships

**What it shows:** the tables the application reads or writes, with the columns that matter to it. Tables that only outside workflows use (`collection_runs`, `collection_cursor`, `feed_cursor`, `search_requests`, `user_marketing`, `waitlist`, `linkedin_post_cursor`) are left out. **Source:** migrations `001`–`036` (later `ALTER`s folded in).

<!-- diagram: db-erd -->
```mermaid
erDiagram
    users ||--o| user_preferences : "user_id (cascade)"
    users ||--o{ user_cvs : "user_id (cascade)"
    users ||--o| notification_settings : "user_id (cascade)"
    users ||--o{ user_job_matches : "user_id (cascade)"
    users ||--o| user_profiles : "user_id (cascade)"
    users ||--o{ referrals : "referrer_id (cascade)"
    users ||--o| referrals : "referred_id unique (cascade)"
    users |o--o{ feedback : "user_id (set null)"
    users |o--o{ jobs : "contributed_by (set null, 035)"
    jobs ||--o{ user_job_matches : "job_id"
    sources |o--o{ jobs : "source_id"
    regions |o--o{ jobs : "region_id"
    companies |o--o{ jobs : "company_id"
    job_fields ||--o{ job_titles : "field_value"
    user_profiles ||..|| public_talent : "view"
    user_preferences ||..|| public_talent : "view (opt-in fields)"

    users {
        uuid id PK
        text external_id UK "Clerk user_… or local:owner"
        citext email "nullable"
        text full_name
        text referral_code "generated: first 10 hex of id"
        timestamptz created_at
    }
    user_preferences {
        uuid user_id FK "unique"
        jsonb location "countries, worldwide"
        text_array work_preference
        text_array job_titles
        text_array skills
        text_array job_types
        text seniority "first of seniorities; old code still reads it"
        text_array seniorities "levels aimed for; empty = any (033)"
        text field
        boolean onboarding_completed
        text_array ai_providers "order = preference"
        jsonb ai_keys_encrypted "provider → iv:ciphertext"
        jsonb ai_models "provider → model id"
        text applicant_name
        text apify_key_encrypted "unused by src/"
    }
    notification_settings {
        uuid user_id PK "FK users (034)"
        boolean new_matches "the bell's switch, default true"
        timestamptz seen_at "last opened the bell; null until the first visit"
    }
    user_cvs {
        uuid id PK
        uuid user_id FK
        text label
        text content "200–10,000 chars"
        text source "pdf | docx | text"
        smallint pages
        text content_hash "unique per user"
        timestamptz last_used_at
    }
    jobs {
        uuid id PK
        text title
        text company
        text description "raw HTML or text"
        text job_type "remote | onsite | hybrid"
        text apply_url UK
        boolean is_active
        boolean is_relevant
        text public_slug UK "trigger-set"
        text origin "collector | member (035)"
        uuid contributed_by FK "member jobs only (035)"
        text dedupe_key "generated: job_dedupe_key(title, company)"
        int source_id FK
        int region_id FK
        int company_id FK
    }
    user_job_matches {
        uuid user_id FK
        uuid job_id FK
        int score "0–100, written outside src/"
        timestamptz scored_at
        text match_reason
        boolean is_bookmarked "written by the app"
        text application_stage "applied | interviewing | offer | closed (032)"
        timestamptz stage_changed_at
    }
    referrals {
        uuid id PK
        uuid referrer_id FK
        uuid referred_id FK
    }
    feedback {
        uuid id PK
        text category
        text message
        text email
        text page_path
        uuid user_id FK
        text status
    }
    user_profiles {
        uuid user_id PK
        text slug UK
        boolean is_public
        boolean show_field
        boolean show_skills
    }
    public_talent {
        text slug
        text display_name
        text field "if show_field"
        text_array skills "if show_skills"
    }
    job_fields {
        int id PK
        text value UK
        text label
    }
    job_titles {
        int id PK
        text field_value FK
        text title "unique lower(title), trigram"
        text source "curated | onet"
    }
    sources {
        int id PK
        text name UK
    }
    regions {
        int id PK
        text country_code UK
    }
    companies {
        int id PK
        text name_key UK
    }
    rate_limits {
        text key PK "policy:subject"
        int count
        timestamptz window_started_at
    }
```

**History worth knowing:** `user_preferences.user_id` first pointed at Supabase's `auth.users` (`001`). Migration `014` introduced the app's own `users` table and moved every foreign key to it. Migration `017` switched to Clerk (dropped `sessions`, `auth_tokens` and `password_hash`, added `external_id`), and `018` made `external_id` required.

---

## G3. Transactions and atomicity

The codebase uses three ways to keep writes consistent:

| Mechanism | Where | Why |
|---|---|---|
| **Explicit transaction** (`transaction(fn)` in `backend/shared/database/client.ts`: `BEGIN` / `COMMIT`, `ROLLBACK` on throw, client always released) | `PgApplicantRepository.saveCv`; `PgJobContributionsRepository.add` | a CV's insert-or-bump plus "keep only the newest N" must happen together, or two saves at once could leave more than N; a site's jobs go in together, each checked against the ones before it, so a repeat in one request goes in once |
| **Single-statement upserts** (`INSERT … ON CONFLICT`) | users, preferences, bookmarks, referrals, CV dedupe | a concurrent first request, or a retried webhook, can't fail on a unique index |
| **Atomic SQL function** | `consume_rate_limit()` (`015_rate_limits.sql`) | count-or-start-window in one upsert, so concurrent calls can't all read the same count |
| **JSONB key-level updates** | `PgAiSettingsRepository` (`ai_keys_encrypted \|\| jsonb_build_object(…)`, `- $2`) | two tabs saving different providers don't overwrite each other |

`queryOne` throws when a query returns more than one row: a lookup meant to be unique that returns two is treated as a bug, never silently resolved to `rows[0]`.

---

## G4. Caching

There is no Redis or other external cache. All caching is in-process memory or in the browser:

| Cache | Where | Lifetime | On failure |
|---|---|---|---|
| pg `Pool` | `backend/shared/database/connection.ts` (`globalThis`, keyed by URL) | process; idle clients 30 s | idle-client errors are logged `[db]`, not fatal |
| Module objects | every `composition.ts` (`globalThis`, keyed by `VERSION`, and `AUTH_ENABLED` for auth) | process | — |
| Job fields | `ListFieldsUseCase` (`job-catalogue/application/job-catalogue.use-cases.ts`) | 5 minutes | serves the last good copy |
| Skill manifests / versions | `GitHubSkillRepository` | 5 minutes / forever; in-flight requests shared | last good manifest for 30 s more |
| Encryption key | `secret-box.ts` (`cachedKey`) | process | reset on failure so a fixed env works without a restart |
| Dashboard access | React `cache()` around `resolveDashboardAccess` | one request | — |
| TanStack Query | browser `QueryClient` | `staleTime` 30 s (skill versions: forever; Apify limits: 60 s) | `smartRetry` |
| HTTP | every API response is `Cache-Control: no-store`; `serverFetch`/`clientFetch` use `cache: "no-store"` | none | — |
| Static flags | `next.config.ts` headers for `/flags/*` | 1 year, immutable | — |

---

## G5. Triggers, generated columns and functions

**Used by the application (confirmed in `src/`):**

| Object | Migration | Effect on the app |
|---|---|---|
| `consume_rate_limit(key, interval)`, `sweep_rate_limits()` | `015` | the rate limiter's store |
| trigger `feedback_flood` → `feedback_flood_guard()` | `011` | raises `check_violation` past 5 submissions a minute in total. `PgFeedbackRepository` maps SQLSTATE `23514` to `TooManyRequestsError` (429) |
| generated column `users.referral_code` | `019` | the referral claim joins on it; the app computes the same value with `referralCodeFor()` |
| trigger `jobs_public_slug` → `set_job_public_slug()` | `009` | gives jobs the slugs the public board serves |
| generated column `jobs.dedupe_key` → `job_dedupe_key(title, company)` | `035` | the contributions insert skips a job already open in the same country under another link; computed for collected rows too, with no change to the collectors |
| index `idx_jobs_dedupe_removed_member` on `(contributed_by, dedupe_key)` for removed member jobs (`origin = 'member' AND NOT is_relevant`) | `036` | a removed member job counts as a duplicate for the member who sent it, so they can't send it back in under another link or place; other members are blocked from its exact link only |
| `next_linkedin_posts(batch, max_age)` | `009`/`022`/`035` | not called by `src/`: the LinkedIn workflow's picks. Since 035, collected jobs only |
| triggers `*_updated_at` → `set_updated_at()` | `001`, `006`, `010`, `014` | `users`, `user_preferences`, `companies`, `user_profiles` |
| trigger `jobs_touch_updated_at`, index `idx_jobs_updated_at_id` | `027` | keeps `jobs.updated_at`, which the jobs feed orders and pages by |
| `job_title_norm(text)`, `job_title_matches(title, wanted)` | `039` | the dashboard's title rule (`job-search/domain/title-match.ts`) in SQL, for the three below. `tests/support/title-match-cases.ts` holds the two to the same cases (`tests/integration/database/title-match.test.ts`) |
| `match_candidate_jobs(user, limit)` | `001`/`012`/`039` | `ScoreMatchesUseCase`'s candidates (`PgSearchStatsRepository` also copies its filters). Since 039: `job_title_matches`, and a job with no workplace counts as on-site, as on the dashboard |
| `new_matching_jobs(user, since)` | `034`/`039` | the bell's count: `match_candidate_jobs`' filter for jobs first seen (`created_at`) after `since` and not in the member's `user_job_matches`. The twin of 012: change one, change both (`tests/integration/database/notifications.test.ts` holds them to the same answer) |
| view `public_talent` (`security_barrier`) | `010` | the talent directory: published profiles only, each field gated by its own toggle |
| `CHECK` constraints | `020`, `021`, `024`, `025` | location shape, worldwide implies remote, `ai_models` shape, applicant name and CV bounds |

**Defined but not called from `src/`** (inferred to be used by outside workflows, per their comments and the README): `collect_targets_public` / `collect_targets_private` (`007`) and `expire_stale_jobs`, `get_feed_cursor`, `set_feed_cursor` (`027`), `collection_alert` (`029`), all called by n8n as `jobak_collector` (see [job pipeline](../features/job-pipeline.md)), `company_key`, `upsert_company`, `companies_to_enrich`, `apply_company_enrichment` (`006`), `next_linkedin_posts`, `mark_linkedin_posted`, `job_public_slug` (`009`, `022`), `profile_slug_base`, `claim_profile_slug`, `set_profile_visibility` (`010`, `014`).

**Row-level security:** most tables have RLS policies written for Supabase's `auth.uid()` (`001`, `004`, `010`, …). The app connects with a direct connection string (`SUPABASE_DB_URL`), not as a Supabase-authenticated user, so these policies are not what protects user data in the app. The application's `WHERE user_id = $1` scoping is ([authentication F6](../system/authentication-flow.md#f6-authorization)). *Inferred:* whether RLS applies at all depends on the role in the connection string. A `postgres` / service role bypasses it.

**Roles beyond the app's own** (`026`, `027`, `029`):

- `anon` and `authenticated` get nothing on `jobs`, `companies`, `sources` or `regions`: no grants and no policies. Listings are public only through Jobak's endpoints.
- `jobak_collector` (no login; n8n logs in as a member of it) can read, add and update `jobs`, add and read `collection_runs`, read `sources` and `regions`, and run the collection, expiry and feed-cursor functions and `collection_alert()` (`029`). Each grant has a matching RLS policy. It is refused everything else (`42501`).

**`SECURITY DEFINER` functions** run with their owner's rights, so who may call one is its whole security. Supabase grants every new function in `public` to `anon` and `authenticated` directly, and its Data API exposes it as an RPC, so `REVOKE … FROM PUBLIC` alone leaves both able to call it. Every definer function is revoked `FROM PUBLIC, anon, authenticated` and then granted to the roles that need it. The test database is plain Postgres, which has no such default grant, so `tests/architecture/definer-functions.test.ts` checks this by reading the migrations. The older ones (`006`, `009`, `010`, `012`, `022`) revoked from PUBLIC only, or not at all; `028` revokes them from all three and grants `service_role` the ones outside workflows call. `tests/integration/database/definer-functions.test.ts` checks the result in the database: no definer function in `public` is executable by `anon` or `authenticated`, and `service_role` keeps the ones it needs. New definer functions also set `search_path = pg_catalog, public, pg_temp` and name their tables with `public.`.

Tests: `tests/integration/database/public-reads.test.ts`, `collector-role.test.ts`, `definer-functions.test.ts`, `tests/architecture/definer-functions.test.ts`.
