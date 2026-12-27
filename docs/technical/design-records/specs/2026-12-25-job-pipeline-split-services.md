# Job pipeline: split services (scraper, n8n, scoring, feed)

Status: draft for approval · 2026-12-25

## Why

Jobak's AI tools, MCP server, LiveKit and Apify work; the job listing does not. Nothing in `src/` writes to `jobs` or scores `user_job_matches`, so the dashboard, `/dashboard/matches`, `/saved` and the public board stay empty on a fresh database. The SQL the old collectors used is already here (`collect_targets_public`, `collect_targets_private`, `match_candidate_jobs`), unused.

The owner wants the collection split out of the app, as it was before: a scraper as its own service and n8n as the scheduler, so a slow or blocked job site never touches the app's function budget, the scraping logic stays private, and the schedules are visible and editable in n8n.

## Decisions (made by the owner)

1. **The scraper is a separate Vercel project in a private repo**, built from the old `services/scraper` (jobak-clone).
2. **n8n, hosted on Hugging Face, is the orchestrator.** It calls the scraper and writes the results **straight to the database**. It makes no calls to Jobak.
3. **Scoring uses each member's own AI key.** Because keys are decrypted only inside Jobak, scoring runs in Jobak, when the member opens the dashboard or presses "Refresh matches". It never runs on a schedule.
4. **Job listings are public through Jobak's endpoints, not through the database.** The `jobs` table becomes private: RLS stays on, and the `anon`/`authenticated` read policies from 001, 006 and 009 are dropped. Visitors read through `GET /api/v1/job-board` (existing) and self-hosted installs through the new feed, each rate-limited, choosing its fields and cleaning descriptions. Search terms, matches, saved jobs and applications stay private to each member.
5. **Self-hosted installs get jobak.net's pool through a read-only feed** (option B). Their own n8n pulls it into their own database.

## Goals

- Fresh jobs land in the shared pool every 15 minutes (catalogue sweep) and every 30 minutes (members' own titles).
- A member with an AI key sees scored matches within one dashboard visit; a member without one sees the unscored pool with a prompt to connect a key.
- A self-hosted install shows real jobs on day one without running any scraper.
- n8n holds no secret that can read member data.

## Non-goals

- No LinkedIn auto-posting (`jobak-post-linkedin` stays out).
- No `services/browser` (Bayt stealth transport); `bayt` stays off.
- No company enrichment (`/api/enrich`) in this round.
- Apify results are not written to the pool; they stay on Apify, as today.
- No Docker compose for self-hosting yet (the Dockerfile round comes separately); this design only makes sure the pieces fit it.

## Anti-goals (would be a failure even if it works)

- n8n with the service-role key, `ENCRYPTION_SECRET`, or any member's AI or Apify key.
- A scheduled job spending a member's AI credit while they are away.
- A provider URL or a provider `switch` outside `integrations/ai/infrastructure/providers/`.
- Any install reading another install's database directly.
- Job data readable through Supabase's REST API (`/rest/v1/...`) with the public anon key, around our rate limits.

## Approaches considered

| | How | Trade-off | Verdict |
|---|---|---|---|
| A | n8n calls the scraper, then POSTs to a Jobak ingest endpoint; Jobak writes | One write path with Zod and tests in the repo; but the owner wants no calls to Jobak | not chosen |
| **B** | **n8n calls the scraper and writes to Postgres with a narrow role** | **No coupling to the app's deploys; n8n's credential is limited by Postgres grants instead of app code** | **chosen** |
| C | n8n only pings Jobak; Jobak calls the scraper and writes | Logic all in the repo; but the app waits on the scraper and n8n is reduced to a clock | not chosen |

Scoring: in n8n (needs decrypted keys, rejected) or in Jobak on visit (**chosen**).
Self-host pool: own pool only (A), **jobak.net feed (B, chosen)**, shared database (C, rejected).

## Architecture

<!-- diagram: job-pipeline-split -->
```mermaid
flowchart LR
  subgraph HF["n8n on Hugging Face (jobak.net)"]
    pub["Collect public<br/>every 15 min"]
    priv["Collect private<br/>every 30 min"]
    exp["Expire stale<br/>nightly"]
  end
  scraper["Scraper<br/>private Vercel project"]
  db[("Postgres<br/>jobs, collection_runs")]
  app["Jobak app"]
  member["Member"]
  feed["GET /api/v1/jobs/feed"]
  subgraph SH["Self-hosted install"]
    shn8n["n8n: Import Jobak feed<br/>hourly"]
    shdb[("its own Postgres")]
    shapp["its Jobak app"]
  end

  pub -- "collect_targets_public()" --> db
  priv -- "collect_targets_private()" --> db
  pub -- "POST /api/scrape" --> scraper
  priv -- "POST /api/scrape" --> scraper
  pub -- "upsert jobs, log run<br/>(role jobak_collector)" --> db
  priv -- "upsert jobs, log run" --> db
  exp -- "expire_stale_jobs()" --> db
  member -- "opens dashboard / Refresh" --> app
  app -- "match_candidate_jobs + member's AI key" --> db
  app --- feed
  shn8n -- "since=cursor" --> feed
  shn8n -- "upsert jobs" --> shdb
  shapp --> shdb
```

## Parts

### 1. Database (migrations in `db/supabase/`, next numbers after 025)

- **Close the database-level public read** (first migration of this work). Today `jobs` ("Anyone can read active jobs", 009), `companies` ("Anyone can read companies", 009), `sources` and `regions` ("Public read …", 001, no `TO` clause, so every role) are readable by `anon` through Supabase's REST API. Nothing in `src/` uses that path: there is no Supabase client and no anon key, and the backend connects over `DATABASE_URL` as the table owner, which RLS does not restrict. The migration:
  - drops those four policies (`DROP POLICY IF EXISTS`, so it re-runs);
  - `REVOKE ALL` on the four tables from `anon` and `authenticated`;
  - keeps `ENABLE ROW LEVEL SECURITY` on all four, so a role with no policy reads nothing;
  - applies on plain Postgres too (the compat file creates `anon`/`authenticated`; there it only tidies grants).
  - The public board keeps working unchanged: its use case reads through the backend's own connection.

- **`jobak_collector` role** (NOLOGIN group role; the install creates a login user in it). Grants:
  - `SELECT, INSERT, UPDATE` on `jobs` (upsert on `apply_url`), no `DELETE`;
  - `INSERT` on `collection_runs`;
  - `SELECT` on `sources`, `regions`;
  - `EXECUTE` on `collect_targets_public(int)`, `collect_targets_private(int)`, `expire_stale_jobs(int)`, and the feed-cursor functions below.
  - Nothing on `user_preferences`, `user_job_matches`, applicant tables or keys.
  - RLS: policies on `jobs` and `collection_runs` that let this role write (the tables have RLS on).
  - Must apply on plain Postgres after `000_supabase_compat.sql`; on Supabase the role must also not be granted to `anon`/`authenticated`.
- **`jobs.updated_at`** (timestamptz, default now) kept by a trigger on insert/update, plus an index on `(updated_at, id)`. The feed's cursor needs it: `created_at` would miss a job that was deactivated or refreshed.
- **`expire_stale_jobs(p_days int default 30)`**: sets `is_active = false` where `scraped_at` is older than `p_days` and the job is still active; returns the count. The upsert refreshes `scraped_at`, so a job still being collected never expires.
- **`feed_cursor`** (single row, like `collection_cursor`) holding the last `(updated_at, id)` imported, with `get_feed_cursor()` / `set_feed_cursor(ts, id)` for the self-hosted importer.
- `sources` must hold a row for every scraper source key (`002_seed_sources.sql` seeds most); a migration adds any that are missing, so no collected job lands with a null `source_id` by accident.
- n8n's own data (workflows, credentials, executions) lives in a separate `n8n` schema owned by a separate login role, never `jobak_collector`.

### 2. Scraper (private repo, e.g. `jobak-net/jobak-scraper`)

Started from the old `services/scraper`, changed as follows:

- Keep `POST /api/scrape` and `GET /api/sources`, guarded by `SCRAPER_SECRET` (`x-scraper-secret`, constant-time compare, as today).
- **Remove `/api/apify`** (it took members' Apify tokens on a server) and `/api/enrich` (out of scope).
- The response stays `{ jobs, meta }`; every job already matches the `jobs` columns plus `source` (the source key), `remote_scope`, `language`. Descriptions are sanitized there (`lib/sanitize.ts`) before n8n inserts them.
- Add `GET /api/health` (no secret, no outbound calls) for uptime pings.
- Keep `vercel.json` (60 s, 1 GB). Each source stays capped at 18 s and they run concurrently.
- Add a small Node server entry and a Dockerfile so the same handlers run outside Vercel (for jobak.net's own fallback and the later compose work).
- The n8n workflow JSON for jobak.net's collectors lives in this repo (`n8n/`), because those workflows only make sense with this scraper.
- Probes (`scripts/*-probe.ts`) carry over; `probe.ts` and `robots-probe.ts` run before every deploy.

### 3. n8n on Hugging Face (jobak.net)

- A Docker Space running the official n8n image.
- `DB_TYPE=postgresdb`, the `n8n` schema and its own login role, so workflows, credentials and history survive restarts. On Supabase use the **session pooler** host (Spaces may not reach the IPv6-only direct host).
- `N8N_ENCRYPTION_KEY` set as a Space secret (credentials are unreadable after a restart without it), plus `WEBHOOK_URL`, `GENERIC_TIMEZONE=UTC`, basic auth or n8n's own owner account on.
- **Keep-alive:** a free Space sleeps after 48 h without outside traffic, and n8n's internal schedule does not count. An external monitor pings the Space's health URL every 5 minutes (Uptime Kuma, already on the roadmap; any free uptime pinger until then).
- Credentials stored in n8n: the scraper URL and secret, and one Postgres credential as a `jobak_collector` user. Nothing else.
- Workflows, rebuilt from the old ones with the Postgres node instead of Supabase REST and no secrets in Code nodes:
  - **Collect public** (every 15 min): `collect_targets_public(1)` → `POST /api/scrape` (`maxAgeDays: 1`, limit 40, ATS slugs from a workflow variable) → map `source` key to `sources.id` and country to `regions.id` (unknown → null) → upsert into `jobs` on `apply_url` (update `scraped_at`, `is_active = true`, description, salary) → insert one `collection_runs` row per term (`found`, `inserted`, `ok`, `detail`).
  - **Collect private** (every 30 min): the same with `collect_targets_private(60)`.
  - **Expire stale** (nightly 03:00 UTC): `expire_stale_jobs(30)`, logged to `collection_runs` as collector `expire`.
  - Every workflow: a failed scraper call logs `ok = false` with the error and continues with the next term; it never aborts the loop.

### 4. Scoring in Jobak (member's own key)

- New use case `ScoreMatchesUseCase` in the `job-search` module (domain port for candidates and match writes; Postgres repository).
  1. `getIntegrationsModule().ai.clientForUser.execute(userId)`; without a key it throws `ai-not-connected` (existing error code).
  2. Candidates: `match_candidate_jobs(userId, 40)` (already excludes jobs scored for this member).
  3. Batches of 15; one `complete()` call per batch, the prompt and JSON shape carried over from the old `Build Scoring Request` node (score 0-100, `match_reason` ≤ 20 words, `tech_stack`, `seniority`, `is_relevant`). `enforceRateLimit` on the provider's policy before each call.
  4. Upsert `user_job_matches` on `(user_id, job_id)`: `score`, `match_reason`, `scored_at = now()` and the other 012 columns. Never touch `is_bookmarked` / `is_applied`. A batch whose reply doesn't parse is skipped and counted, not fatal.
  5. Returns `{ scored, skipped, remaining }` (`remaining`: whether more candidates are left, so the page can offer another round).
- Route `POST /api/v1/matches/refresh`: `withMiddlewares({ auth: "required", rateLimit: "matches.refresh" })`, new policy (e.g. 4 per minute per user). Contract in `src/shared/contracts/matches.ts`.
- MCP: a `refresh_job_matches` tool calling the same use case (the existing `list_job_matches` then shows the result).
- Frontend (`job-search` module): on dashboard open, if the member has an AI key and the jobs list contains unscored jobs, fire the refresh mutation once per visit; a "Refresh matches" button does the same on demand. Without a key: the unscored pool is shown (score `null` is already supported) with a link to connect a key. Errors show `error.message` from the shared error codes.

### 5. Feed (jobak.net publishes, self-hosted installs import)

- Route `GET /api/v1/jobs/feed?since=<cursor>&limit=<n>` in `(public)`, rate policy `jobs-feed` (e.g. 30 per minute per IP), `limit` default 200, max 500.
- Off unless `JOBS_FEED_ENABLED=true` (jobak.net sets it; a self-hosted install doesn't publish by default). Off answers 404.
- Answer `{ jobs, next }`, ordered by `(updated_at, id)`; `next` is an opaque cursor (base64 of both), null when caught up. Each job carries the `jobs` columns that make sense across installs: title, company, location, job_type, description, apply_url, salary_text, posted_at_source, tech_stack, seniority, is_relevant, is_active, external_id, scraped_at, updated_at, **source name** and **country code** (ids differ per install). Inactive jobs are included so importers can deactivate them.
- Contract `src/shared/contracts/jobs-feed.ts`; Zod schema for the query; use case in the `job-board` module.
- Self-hosted workflow **Import Jobak feed** (hourly), shipped in this repo under `deploy/n8n/import-jobak-feed.json`: `get_feed_cursor()` → GET feed pages until `next` is null (stop after 10 pages per run) → map source name / country code to local ids → upsert on `apply_url` → `set_feed_cursor(...)` → `collection_runs` row with collector `feed`.
- Self-hosted installs reach jobak.net, never the reverse. `JOBAK_FEED_URL` (default `https://jobak.net`) is a workflow variable.

## What self-hosted members see

The dashboard reads its own database as always: the shared pool (from the feed, plus anything else written into `jobs`), and their own scored matches. With the scraper private, a self-hosted install has no collection of its own unless its owner plugs in a scraper with the same `/api/scrape` contract (documented in `docs/technical/features/`). *(Builder's reading, marked: the owner made the scraper private on purpose, so self-hosters getting the feed only is intended.)*

## Security

- n8n's database credential can write job listings and nothing else; a leaked n8n can pollute the public pool, not read members' data. Descriptions are sanitized at the scraper and again on read (`sanitizeDescription`).
- `SCRAPER_SECRET` lives in two places: the Vercel project and n8n's credential store.
- The feed is a public read of data the public board already shows; rate limit and page cap bound bulk copying.
- Listings are public only through Jobak's endpoints. The database grants nothing to `anon`/`authenticated` on `jobs`, `companies`, `sources`, `regions`, and the owner switches off Supabase's Data API, so the REST door is closed for every table, not just these.

## Testing

- Migrations: `pnpm test:integration` builds from `db/supabase/` + `db/postgres/000_supabase_compat.sql`; integration tests prove `jobak_collector` can upsert `jobs` and insert `collection_runs` but is refused on `user_job_matches`, `user_preferences` and `DELETE FROM jobs`; `expire_stale_jobs` and the `updated_at` trigger behave as stated.
- Scoring: unit tests for prompt building and reply parsing (bad JSON, missing entries, out-of-range scores); integration test of `POST /api/v1/matches/refresh` with a fake AI client (no key → `ai-not-connected`; scored rows written; bookmarks untouched).
- Closing the public read: an integration test that, as `anon` and as `authenticated` (`SET ROLE`), `SELECT` on `jobs`, `companies`, `sources` and `regions` is refused or returns no rows, while `GET /api/v1/job-board` still returns active jobs.
- Feed: integration tests for ordering, cursor round trip, inactive rows included, `limit` cap, 404 when disabled.
- MCP: integration test for `refresh_job_matches`; the `mcp-tools` architecture test covers registration.
- n8n workflows and the scraper are checked by running them against staging (the scraper's own probes cover the sources).

## Left to the builder

Exact migration numbers and file names; the batch prompt's wording beyond the carried-over shape; the dashboard's copy and where the Refresh button sits; rate-limit numbers within the ranges above; how the n8n Postgres node expresses the upsert.

## Owner's to-do (outside the repo)

Create the private scraper repo and its Vercel project (Hobby is for non-commercial use, and deploying an organization's private repo may need Pro: check); set `SCRAPER_SECRET`; create the Hugging Face Space and its secrets; create the `jobak_collector` and `n8n` login users on staging's database; set up the uptime ping; set `JOBS_FEED_ENABLED=true` on jobak.net; switch off the Data API in the Supabase project settings (staging, then production), after checking that no outside tool reads through `/rest/v1/`.
