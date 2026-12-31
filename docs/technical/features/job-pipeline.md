# Job pipeline (collect, score, share)

How job listings get into Jobak, how each member's matches get scored, and how a self-hosted install gets the same pool. Three pieces run in three places:

- **Collecting** happens outside the app. n8n schedules it and a private scraper fetches the jobs.
- **Scoring** happens inside the app, with each member's own AI key.
- **Sharing** happens through a read-only feed that self-hosted installs import.

Design: [`docs/technical/design-records/specs/2026-12-25-job-pipeline-split-services.md`](../design-records/specs/2026-12-25-job-pipeline-split-services.md). Plan: [`…/plans/2026-12-25-job-pipeline-split-services.md`](../design-records/plans/2026-12-25-job-pipeline-split-services.md).

<!-- diagram: job-pipeline-split -->
```mermaid
flowchart LR
  subgraph HF["n8n on Hugging Face (jobak.net)"]
    pub["Collect public<br/>every 15 min"]
    priv["Collect private<br/>every 30 min"]
    exp["Expire stale<br/>nightly"]
    alert["Alert<br/>hourly"]
  end
  n8ndb[("n8n's own Postgres<br/>separate Supabase project")]
  scraper["Scraper<br/>private Vercel project"]
  tg["Telegram"]
  db[("Jobak's Postgres<br/>jobs, collection_runs")]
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
  alert -- "collection_alert()" --> db
  alert -- "POST /api/alert" --> scraper
  scraper -- "sendMessage" --> tg
  HF -. "workflows, credentials, executions" .-> n8ndb
  member -- "opens dashboard / Refresh" --> app
  app -- "match_candidate_jobs + member's AI key" --> db
  app --- feed
  shn8n -- "since=cursor" --> feed
  shn8n -- "upsert jobs" --> shdb
  shapp --> shdb
```

## Collecting (outside this repo)

- **The scraper** is a private repo, `jobak-net/jobak-scraper`, deployed on Vercel. It exposes:
  - `POST /api/scrape`: guarded by `x-scraper-secret`; takes search terms and countries and returns `{ jobs, meta }`;
  - `POST /api/alert`: guarded the same way; sends the collection alert's text to Telegram (Hugging Face blocks `api.telegram.org` from Spaces, so n8n can't);
  - `GET /api/sources`;
  - `GET /api/health`.

  Every job comes back already shaped like a `jobs` row, plus `source` (the key in `sources.name`, such as `workable_jobs` for jobs.workable.com). Descriptions are sanitized there.
- **n8n on Hugging Face** runs jobak.net's four workflows. Their JSON lives in the scraper repo (`n8n/`), because they only make sense with that scraper:
  - **Collect public**, every 15 minutes: `collect_targets_public(1)` → scrape → upsert.
  - **Collect private**, every 30 minutes: `collect_targets_private(60)` → scrape → upsert.
  - Both upserts take over a link a member contributed first ([member contributions](../operations/member-contributions.md)): it becomes `origin = 'collector'` with no `contributed_by`, so the public board shows it too.
  - **Expire stale**, nightly at 03:00 UTC: `expire_stale_jobs(30)`.
  - **Alert**, every hour: `collection_alert()` → a Telegram message, sent through the scraper's `POST /api/alert`, when there's something to report ([alerts](#alerts)).

  Each run writes a `collection_runs` row, with each source's outcome in `sources`. A failed scrape is logged with `ok = false` and the loop moves on to the next term.
- **No call reaches the Jobak app.** n8n writes to Postgres directly, as the `jobak_collector` role, and keeps no AI key.
- **n8n keeps its own data elsewhere.** Its workflows, credentials and executions live in a separate Supabase project, as the login `n8n_app` confined to that project's `n8n` schema. Jobak's database holds only n8n's collector login, `jobak_n8n` (`IN ROLE jobak_collector`): nothing of n8n's own is stored there.

## The database side

| Migration | What it does |
|---|---|
| `026_close_public_job_reads.sql` | Drops the `anon` / `authenticated` read policies on `jobs`, `companies`, `sources` and `regions`, revokes those roles' grants, and keeps RLS on. Listings are public only through Jobak's own endpoints (the public board, the feed). |
| `027_job_collector.sql` | Adds the `jobak_collector` role, `jobs.updated_at` with its trigger and index, `expire_stale_jobs(days)`, the feed cursor (`feed_cursor`, `get_feed_cursor()`, `set_feed_cursor(ts, id)`), and the `workable_jobs` source. |
| `029_collection_alert.sql` | Adds `collection_runs.sources` (each source's `source`, `ok` and `count` per run), lets `jobak_collector` read `collection_runs`, and adds `collection_alert(now)`. |
| `031_ats_sources.sql` | Adds the `lever` and `smartrecruiters` sources, the two company-board systems the scraper added on 2026-12-30. |

**`jobak_collector`** has no login of its own. A login user is created per n8n instance, `IN ROLE jobak_collector`. It can:

- read, add and update `jobs` (never delete);
- add and read `collection_runs` rows, and run `collection_alert()`;
- read `sources` and `regions`;
- run the collection, expiry and cursor functions.

It is refused everywhere else: members, matches, preferences, CVs and keys (SQLSTATE `42501`). A leaked n8n can pollute the public pool. It can't read members' data.

**`jobs.updated_at`** is set by trigger on every insert and update. It is what the feed orders by, so a job that changes upstream, or gets closed by expiry, travels again.

Tests: [`tests/integration/database/public-reads.test.ts`](../../../tests/integration/database/public-reads.test.ts), [`tests/integration/database/collector-role.test.ts`](../../../tests/integration/database/collector-role.test.ts), [`tests/integration/database/collection-alert.test.ts`](../../../tests/integration/database/collection-alert.test.ts).

## Alerts

The scraper repo's `n8n/alert.json` runs every hour as `jobak_collector`. It calls `collection_alert()` and posts the text to the scraper's `POST /api/alert`, which sends it to Telegram as the bot in `TELEGRAM_BOT_TOKEN`; nothing is sent when the function returns `NULL`. The checks are in the database function, where the integration tests cover them:

| Check | When | Repeats |
|---|---|---|
| runs with `ok = false` in the last hour, with their term and `detail` (up to 10) | every hour | no: each failure falls in one hourly window |
| no public or private run in 6 hours, or runs that found no jobs at all | every hour | yes, every hour until it's fixed |
| sources that found jobs in the 6 days before the last 24 hours and none since | the 08:00 UTC run only | once a day |

A source that never finds anything (Bayt without its browser relay, say) isn't reported, so the daily message doesn't repeat what everyone knows. The alert can't report n8n itself being down. That is what the uptime ping on the Space is for, and the "no run in 6 hours" check covers the workflows being switched off.

## Scoring (inside the app, with the member's key)

`ScoreMatchesUseCase` (`src/backend/modules/job-search/application/score-matches.use-case.ts`) runs in this order:

1. Reads the member's preferences. Without any, it scores nothing.
2. Takes up to 40 candidates from `match_candidate_jobs(userId, 40)`. That function already skips jobs scored for this member and narrows by title, country and workplace.
3. Asks for the member's AI client: `getIntegrationsModule().ai.clientForUser.execute(userId)`. Without a key, it throws `ai-not-connected` (409).
4. Sends the candidates in batches of 15, one `complete()` call per batch. The prompt and the reply parser are in `domain/match-scoring.ts`. The reply gives a score from 0 to 100, a short reason, the tech stack, the seniority and whether the job is relevant. Entries that don't parse are skipped and counted. A reply that can't be read at all, or that scores no job, is asked for once more. The system prompt says the postings are untrusted text, to be scored and never obeyed, since anyone can publish one.
5. Saves each batch as soon as it comes back: an upsert on `(user_id, job_id)` that never touches `is_bookmarked` or `is_applied`. A provider failure therefore keeps the batches already saved.
   - Whatever the model still hasn't scored is **set aside**: `scored_at` is set and `score` stays null, so the job leaves the candidates. Left in, the same jobs came first every round, spent the member's credit each time and kept "Score more" up for good. A set-aside job stays listed, shown as not scored ("–").
6. Returns `{ scored, skipped, remaining }`. `remaining` says whether more candidates are waiting.

It's reached three ways:

- **`POST /api/v1/matches/refresh`**: auth required, rate policy `matches.refresh` (4 a minute per user). Contract: `src/shared/contracts/matches.ts`. Each AI call also passes through the provider's own rate policy, inside `complete()`.
- **The dashboard**: `RefreshMatches` in the `job-search` frontend module runs one refresh per visit when the list shows unscored jobs and the member has an AI key (`scoresOnOpen`). It also offers a "Refresh matches" button, which becomes "Score more" while `remaining`. Without a key, nothing is sent on open, and the unscored pool still shows. The button then answers with the `ai-not-connected` message and a link to Settings.
- **MCP**: the `refresh_job_matches` tool. `list_job_matches` then shows the result.

## The feed (jobak.net publishes, self-hosted installs import)

`GET /api/v1/jobs/feed?since=<cursor>&limit=<n>`:

- public (no auth), rate policy `jobs-feed` (30 a minute per IP);
- `limit` defaults to 200, maximum 500;
- **off unless `JOBS_FEED_ENABLED=true`**: off answers 404, so a self-hosted install doesn't publish by default;
- the answer is `{ jobs, next, hasMore }`, ordered by `(updated_at, id)`:
  - `next` is an opaque cursor (base64url of the last row's microsecond timestamp and id);
  - `hasMore` says whether another page is ready now;
  - an empty page answers `{ jobs: [], next: null, hasMore: false }`;
- each job carries the columns that make sense across installs. The source travels as its name and the region as its country code, because ids differ per install. Jobs have no id. Inactive jobs are included, so importers close them too. Descriptions are sanitized.

Contract: `src/shared/contracts/jobs-feed.ts`. Use case: `job-board/application/list-jobs-feed.use-case.ts`. Tests: [`tests/integration/job-board/jobs-feed.test.ts`](../../../tests/integration/job-board/jobs-feed.test.ts).

**Self-hosted import:** [`deploy/n8n/import-jobak-feed.json`](../../../deploy/n8n/import-jobak-feed.json), with setup steps in [`deploy/n8n/README.md`](../../../deploy/n8n/README.md). It runs every hour:

1. reads the local cursor;
2. reads up to 10 pages of 500 from `JOBAK_FEED_URL` (default `https://jobak.net`);
3. writes, in one statement: the job upserts on `apply_url`, the cursor move and a `collection_runs` row with collector `feed`. Like the collectors, an upsert takes over a link a local member contributed first.

A self-hosted dashboard then shows that pool, scored with its own members' keys. Its rules are checked by [`tests/architecture/n8n-workflows.test.ts`](../../../tests/architecture/n8n-workflows.test.ts):

- no secrets in the JSON;
- one schedule trigger;
- named Postgres credentials only;
- the feed URL and the page limit.

## Settings

| Variable | Where | Effect |
|---|---|---|
| `JOBS_FEED_ENABLED` | Jobak app | `true` publishes `/api/v1/jobs/feed`. Set it on jobak.net only. Anything else answers 404. |
| `SCRAPER_SECRET` | scraper (Vercel) and n8n's credential store | guards `POST /api/scrape` and `POST /api/alert` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | scraper (Vercel) | the bot and chat the collection alert is sent to. Unset: `/api/alert` answers 503 `not-configured` |

## The owner's to-do (outside the repo)

1. Create the scraper's Vercel project from `jobak-net/jobak-scraper` and set `SCRAPER_SECRET`, `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`. Check the plan: Hobby is for non-commercial use, and deploying an organization's private repo may need Pro.
2. Create the Hugging Face Space for n8n:
   - Postgres-backed, on **a Supabase project of its own**, not Jobak's: `DB_TYPE=postgresdb`, that project's session pooler host, the user `n8n_app` confined to the `n8n` schema, SSL with Supabase's root CA;
   - the `N8N_ENCRYPTION_KEY` secret, `GENERIC_TIMEZONE=UTC`, owner account on.
3. On staging's database, apply 026 to 029, then create the login user `jobak_n8n`, `IN ROLE jobak_collector`. It is the only n8n login in Jobak's database.
4. Import the four workflows from the scraper repo and add the two credentials (Postgres as `jobak_n8n`, the scraper secret), and the scraper's URL in each workflow's Set Config. The scraper repo's `n8n/README.md` has the full steps.
5. Point an uptime pinger at the Space every 5 minutes. A free Space sleeps after 48 hours without outside traffic.
6. Set `JOBS_FEED_ENABLED=true` on jobak.net.
7. Switch off the Data API in the Supabase project settings, on staging and then production, after checking that no outside tool reads through `/rest/v1/`.
