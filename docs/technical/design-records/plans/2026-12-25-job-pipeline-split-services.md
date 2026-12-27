# Job pipeline (Jobak repo part) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Jobak's side of the split job pipeline work: lock job tables to Jobak's own endpoints, give n8n a narrow database role, score matches with the member's own AI key, and publish a feed self-hosted installs can import.

**Architecture:** Two migrations (close public reads; collector role + `updated_at` + expiry + feed cursor). Scoring is a use case in the `job-search` module behind `POST /api/v1/matches/refresh`, an MCP tool and a dashboard component. The feed is a use case in the `job-board` module behind `GET /api/v1/jobs/feed`. A self-hosted n8n workflow JSON ships in `deploy/n8n/`.

**Tech Stack:** Next.js 16 route handlers with `withMiddlewares`, Postgres (`query` from `@/backend/shared/database`), Zod, `node:test`, TanStack Query.

**Spec:** `docs/technical/design-records/specs/2026-12-25-job-pipeline-split-services.md`

**Out of this plan (a second plan, other repos):** the private scraper repo, and jobak.net's n8n workflows on Hugging Face (Collect public, Collect private, Expire stale). This plan builds the database objects those workflows call.

## Global Constraints

- The developer commits: leave every change in the working tree; no `git commit`, no push.
- AGENTS.md rules hold: routes wrapped in `withMiddlewares`; Zod schemas one per file in `validation/`, tied to contracts with `satisfies z.ZodType<…>`; contracts in `src/shared/contracts/`; errors thrown from `src/backend/shared/exceptions/` with codes from `src/shared/errors/error-codes.ts`; the frontend never imports `src/backend`.
- AI: only `getIntegrationsModule().ai.clientForUser.execute(userId)` and `complete()`; no provider name, URL or `switch` outside `integrations/ai/infrastructure/providers/`.
- Migrations go in `db/supabase/`, numbered `026_…`, `027_…`, re-runnable (`IF NOT EXISTS`, `DROP … IF EXISTS`, `CREATE OR REPLACE`), and must apply on plain Postgres after `db/postgres/000_supabase_compat.sql`.
- Tests live in `tests/`; integration tests touch only `_test` databases (`pnpm db:test:up` first).
- Spec values: candidates per refresh **40**, batch size **15**, prompt truncation title **200** / company **120** / location **120** / description **900** chars, `match_reason` **≤ 20 words**; feed `limit` default **200**, max **500**; self-hosted import stops after **10** pages per run; `expire_stale_jobs` default **30** days; n8n's role is named **`jobak_collector`**; feed is off unless **`JOBS_FEED_ENABLED=true`**, and answers **404** when off.
- After any docs change: `node docs/site/tools/build.mjs` passes.

## Review Focus

1. A member whose refresh fails halfway (provider limits batch 2 of 3): batch 1's scores must already be saved, and the error reaches the member as the shared message. → Task 4 test "a provider failure after one batch keeps that batch's scores".
2. A reply that scores the same index twice or an index that isn't in the batch: one row per job, no write for a job not sent. → Task 3 tests.
3. Refresh run twice in a row: the second call scores nothing and makes no AI call (scored jobs leave the candidate list). → Task 4 test.
4. A feed cursor that is garbage or tampered with: 400 validation, never a 503. → Task 7 test.
5. A job that n8n upserts again after it was expired: it comes back active and its `updated_at` moves, so self-hosted installs re-import it. → Task 2 test.

---

### Task 1: Close the database-level public read

**Files:**
- Create: `db/supabase/026_close_public_job_reads.sql`
- Test: `tests/integration/database/public-reads.test.ts`

**Interfaces:**
- Produces: `anon` and `authenticated` have no grants and no policies on `jobs`, `companies`, `sources`, `regions`; RLS stays enabled on all four.

- [ ] **Step 1: Write the failing test** (`describe("public reads are closed")`, `useTestDatabase()`, a `pg` `Client` on `db.url()`; each check runs `BEGIN; SET LOCAL ROLE <role>; SELECT count(*) FROM <table>; ROLLBACK`)
  - `test("anon cannot read jobs, companies, sources or regions")`: for each table, after `seedJob()`, the select either rejects with code `42501` or returns `0`.
  - `test("authenticated cannot read them either")`: the same for `authenticated`.
  - `test("the public board still lists active jobs")`: `seedJob({ title: "Data Analyst" })`, then `call(GET from "@/app/api/v1/(public)/job-board/route", { path: "/api/v1/job-board" })` → 200 and the job is in the page.
- [ ] **Step 2: Run it and watch the first two fail**
  Run: `pnpm test:integration -- tests/integration/database/public-reads.test.ts`
  Expected: the anon/authenticated tests FAIL (rows are readable through the 001/009 policies); the board test passes.
- [ ] **Step 3: Write `026_close_public_job_reads.sql`**: `DROP POLICY IF EXISTS` for `"Anyone can read active jobs"` and `"Authenticated users can read jobs"` on `jobs`, `"Anyone can read companies"` and `"Authenticated users can read companies"` on `companies`, `"Public read sources"` on `sources`, `"Public read regions"` on `regions`; `REVOKE ALL ON jobs, companies, sources, regions FROM anon, authenticated`; `ALTER TABLE … ENABLE ROW LEVEL SECURITY` on all four. A header comment says why (spec §1: nothing in `src/` uses Supabase's REST API).
- [ ] **Step 4: Rebuild the template and run the test**
  Run: `TEST_DATABASE_URL="postgres://jobak:jobak@localhost:54329/jobak_test?sslmode=disable" node --import tsx --import ./tests/support/hooks.mjs tests/support/prepare.ts template && pnpm test:integration -- tests/integration/database/public-reads.test.ts`
  Expected: PASS (3/3). Then `pnpm test:integration` passes whole (the job-board, jobs and MCP suites read through the owner connection).
- [ ] **Step 5: Leave the change in the working tree.**

### Task 2: The collector role, `updated_at`, expiry and the feed cursor

**Files:**
- Create: `db/supabase/027_job_collector.sql`
- Test: `tests/integration/database/collector-role.test.ts`

**Interfaces:**
- Consumes: Task 1 (no public policies left to collide with).
- Produces (all used by the scraper plan's n8n workflows and by Task 7/8):
  - role `jobak_collector` (NOLOGIN);
  - `jobs.updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`, set by trigger `jobs_touch_updated_at` (BEFORE INSERT OR UPDATE), index `idx_jobs_updated_at_id ON jobs(updated_at, id)`;
  - `expire_stale_jobs(p_days INT DEFAULT 30) RETURNS INT`;
  - table `feed_cursor (id INT PRIMARY KEY CHECK (id = 1), updated_at TIMESTAMPTZ, job_id UUID)` seeded with one row of nulls;
  - `get_feed_cursor() RETURNS TABLE(updated_at TIMESTAMPTZ, job_id UUID)`, `set_feed_cursor(p_updated_at TIMESTAMPTZ, p_job_id UUID) RETURNS VOID`.

- [ ] **Step 1: Write the failing tests** (helper `asCollector(sql, params)`: `BEGIN; SET LOCAL ROLE jobak_collector; …; COMMIT`, rethrowing errors)
  - `test("the collector upserts a job on apply_url")`: insert a row, then the same `apply_url` with a new title via `ON CONFLICT (apply_url) DO UPDATE SET title = EXCLUDED.title, scraped_at = now(), is_active = true`; the owner connection sees one row with the new title.
  - `test("the collector logs a run")`: `INSERT INTO collection_runs (collector, term, found, inserted, ok) VALUES ('public','Data Analyst',3,2,true)` succeeds.
  - `test("the collector reads sources and regions, and calls the target functions")`: `SELECT count(*) FROM sources` > 0; `SELECT collect_targets_public(1)` returns a value without error; `SELECT * FROM get_feed_cursor()` returns one row.
  - `test("the collector cannot read members' data or delete jobs")`: each of `SELECT 1 FROM user_job_matches`, `SELECT 1 FROM user_preferences`, `DELETE FROM jobs` rejects with code `42501`.
  - `test("every scraper source key has a sources row")`: names `wuzzuf, bayt, talent, forasna, remoteok, remotive, weworkremotely, himalayas, jobicy, arbeitnow, greenhouse, ashby, workable` all exist.
  - `test("updated_at moves on update")`: seed, read `updated_at`, `UPDATE jobs SET title = 'x'`, read again → strictly later.
  - `test("expire_stale_jobs deactivates only stale active jobs")`: one job with `scraped_at = now() - interval '31 days'`, one fresh; `SELECT expire_stale_jobs(30)` returns `1`; stale `is_active = false`, fresh still true.
  - `test("an expired job upserted again is active with a newer updated_at")` (Review Focus 5).
  - `test("set_feed_cursor stores what get_feed_cursor returns")`.
- [ ] **Step 2: Run them and watch them fail**
  Run: `pnpm test:integration -- tests/integration/database/collector-role.test.ts`
  Expected: FAIL: `role "jobak_collector" does not exist` (the sources-key test passes already: `002_seed_sources.sql` seeds all 13; keep it as a guard).
- [ ] **Step 3: Write `027_job_collector.sql`**
  - `DO $$ … IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jobak_collector') THEN CREATE ROLE jobak_collector NOLOGIN; …$$`.
  - Grants: `SELECT, INSERT, UPDATE ON jobs`; `INSERT ON collection_runs`; `SELECT ON sources, regions`; `USAGE` on the sequences these inserts need (`collection_runs` uses `gen_random_uuid()`, so check `jobs`/`collection_runs` for serial columns and grant only those); `EXECUTE ON FUNCTION collect_targets_public(INT), collect_targets_private(INT), expire_stale_jobs(INT), get_feed_cursor(), set_feed_cursor(TIMESTAMPTZ, UUID)`.
  - Policies (`DROP POLICY IF EXISTS` first): on `jobs` `FOR SELECT`, `FOR INSERT WITH CHECK (true)`, `FOR UPDATE USING (true) WITH CHECK (true)`, each `TO jobak_collector`; on `collection_runs` `FOR INSERT TO jobak_collector WITH CHECK (true)`; on `sources` and `regions` `FOR SELECT TO jobak_collector USING (true)`.
  - `updated_at` column, backfilled `= COALESCE(scraped_at, created_at)` before the `NOT NULL`, the trigger function `jobs_touch_updated_at()` (`NEW.updated_at := now()`), the trigger, the index.
  - `expire_stale_jobs`: `SECURITY DEFINER`, `SET search_path = public`, `UPDATE jobs SET is_active = false WHERE is_active AND scraped_at < now() - make_interval(days => p_days)`, returns the row count. `REVOKE ALL … FROM PUBLIC`.
  - `feed_cursor` (RLS on, no policies) and its two functions, `SECURITY DEFINER`, `REVOKE ALL … FROM PUBLIC`.
  - Does not grant anything to `anon`, `authenticated` or `PUBLIC`.
- [ ] **Step 4: Rebuild the template (Task 1 Step 4 command) and run the tests**
  Expected: PASS (9/9); `pnpm test:integration` passes whole, including `migrations.test.ts`.
- [ ] **Step 5: Leave the change in the working tree.**

### Task 3: Scoring prompt and reply parser (pure)

**Files:**
- Create: `src/backend/modules/job-search/domain/match-scoring.ts`
- Test: `tests/unit/backend/job-search/domain/match-scoring.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const MATCH_CANDIDATE_LIMIT = 40;
  export const MATCH_BATCH_SIZE = 15;
  export interface ScoringProfile { field: string | null; jobTitles: string[]; keywords: string[]; seniority: string | null; workModes: string[]; countries: string[]; worldwide: boolean; }
  export interface ScoringJob { id: string; title: string; company: string; location: string | null; jobType: string | null; description: string | null; }
  export interface ScoredMatch { jobId: string; score: number; matchReason: string; techStack: string[]; seniority: "junior" | "mid" | "senior" | "lead" | null; isRelevant: boolean; }
  export function toScoringProfile(preferences: JobPreferences): ScoringProfile;
  export function buildScoringPrompt(profile: ScoringProfile, jobs: ScoringJob[]): { system: string; user: string };
  export function parseScoringReply(text: string, jobs: ScoringJob[]): ScoredMatch[] | null;
  export function batches<T>(items: T[], size: number): T[][];
  ```
  (`JobPreferences` from `@/shared/contracts/preferences`.)

- [ ] **Step 1: Write the failing tests**
  - `buildScoringPrompt` puts each job at its index `i`, truncates title to 200, company 120, location 120, description 900 (a 1,000-char description appears as 900); names every profile line (field, target titles, keywords, seniority, work modes, location `"Worldwide"` when `worldwide`); `system` asks for strict JSON only; `user` asks for `{"results":[…]}` with `i`, `score` 0-100, `tech_stack`, `seniority`, `is_relevant`, `match_reason` (max 20 words), and states the 90/70/50/30 bands.
  - `parseScoringReply` maps a valid reply to `ScoredMatch[]` by index, lower-casing `tech_stack`.
  - returns `null` for text that is not JSON, and for JSON without a `results` array.
  - drops an entry whose `i` is outside the batch, whose `score` is outside 0-100 or not an integer, or whose `seniority` is not one of the four or null (Review Focus 2).
  - keeps the first of two entries with the same `i` (Review Focus 2).
  - accepts a reply wrapped in a ```` ```json ```` fence (some providers add one despite JSON mode).
  - `batches([1..16], 15)` → lengths `[15, 1]`; `batches([], 15)` → `[]`.
  - `toScoringProfile` maps `location.countries`/`location.worldwide` and copies titles, keywords, work modes.
- [ ] **Step 2: Run them and watch them fail**
  Run: `pnpm test -- tests/unit/backend/job-search/domain/match-scoring.test.ts`
  Expected: FAIL: cannot find module `match-scoring`.
- [ ] **Step 3: Implement** in `match-scoring.ts`, validating the reply with a Zod schema local to the file (per-entry `safeParse`, so one bad entry doesn't sink the rest); `matchReason` trimmed to 200 chars.
- [ ] **Step 4: Run them and watch them pass**; then `pnpm test` passes whole.
- [ ] **Step 5: Leave the change in the working tree.**

### Task 4: Score matches: use case, repository, route

**Files:**
- Create: `src/shared/contracts/matches.ts`
- Create: `src/backend/modules/job-search/domain/match-scoring.repository.ts`
- Create: `src/backend/modules/job-search/infrastructure/pg-match-scoring.repository.ts`
- Create: `src/backend/modules/job-search/application/score-matches.use-case.ts`
- Create: `src/app/api/v1/(jobs)/matches/refresh/route.ts`
- Create: `tests/support/ai-provider-stub.ts`
- Modify: `src/backend/modules/job-search/composition.ts` (add `scoreMatches`, bump `VERSION` to 5)
- Modify: `src/backend/shared/rate-limit/policies.ts` (add `"matches.refresh"`)
- Test: `tests/integration/job-search/match-refresh.test.ts`

**Interfaces:**
- Consumes: Task 3's exports; `PreferencesReader` (existing port); `getIntegrationsModule().ai.clientForUser`.
- Produces:
  ```ts
  // src/shared/contracts/matches.ts
  export const MATCHES_REFRESH_API_PATH = "/api/v1/matches/refresh";
  export interface MatchesRefreshResult { scored: number; skipped: number; remaining: boolean; }
  // domain port
  export interface MatchScoringRepository {
    candidates(userId: string, limit: number): Promise<ScoringJob[]>; // match_candidate_jobs($1, $2)
    saveScores(userId: string, matches: ScoredMatch[]): Promise<void>;
  }
  // use case
  export type AiClientSource = (userId: string) => Promise<Pick<AiClient, "complete">>;
  export class ScoreMatchesUseCase { constructor(preferences: PreferencesReader, repository: MatchScoringRepository, ai: AiClientSource); execute(userId: string): Promise<MatchesRefreshResult>; }
  // module: getJobSearchModule().scoreMatches
  ```
  Policy: `"matches.refresh": { limit: 4, windowSeconds: 60, by: "user" }`.

- [ ] **Step 1: Write the stub** `tests/support/ai-provider-stub.ts`: `startGroqStub(reply: (requestBody: unknown) => string | { status: number }): { stop(): void; calls(): number }`, replacing `globalThis.fetch` for `https://api.groq.com/openai/v1/chat/completions` only (pattern: `tests/support/github-skills.ts`), answering `{ choices: [{ message: { content }, finish_reason: "stop" }], model: "stub", usage: { prompt_tokens: 1, completion_tokens: 1 } }`.
- [ ] **Step 2: Write the failing tests** (`useTestDatabase()`; helpers from `ai-settings.test.ts`: owner via `getMe`, preferences via `VALID_PREFERENCES`, key via `new PgAiSettingsRepository().saveKey(owner, "groq", await encryptSecret("sk-test-stub"), null)`; jobs via `seedJob({ title })` with titles matching `VALID_PREFERENCES.jobTitles`; the stub's reply builds `{"results":[…]}` from the indices it sees in the request)
  - `"before preferences, refresh scores nothing and calls no AI"` → 200 `{ scored: 0, skipped: 0, remaining: false }`, `calls() === 0`.
  - `"with candidates but no AI key, refresh is ai-not-connected"` → error body `code === "ai-not-connected"`.
  - `"refresh scores the candidates and keeps a bookmark"`: two matching jobs, bookmark one first; → `scored: 2`; `GET /api/v1/jobs` shows both with non-null scores and the bookmark still `true`.
  - `"a second refresh scores nothing and calls no AI"` (Review Focus 3): after the previous flow, `calls()` unchanged.
  - `"sixteen candidates take two AI calls"`: 16 matching jobs → `calls() === 2`, `scored: 16`, `remaining: false`.
  - `"an unreadable reply is skipped, not fatal"`: stub returns `"not json"` → 200, `scored: 0, skipped: 2`, no `scored_at` rows.
  - `"a provider failure after one batch keeps that batch's scores"` (Review Focus 1): 16 jobs, stub answers the first call and `{ status: 429 }` to the second → response code `ai-provider-limited`; 15 rows have `scored_at`.
  - `"refresh needs a signed-in user"` is covered by the route-auth architecture test; no test here.
- [ ] **Step 3: Run them and watch them fail**
  Run: `pnpm test:integration -- tests/integration/job-search/match-refresh.test.ts`
  Expected: FAIL: cannot find module `@/app/api/v1/(jobs)/matches/refresh/route`.
- [ ] **Step 4: Implement**
  - `PgMatchScoringRepository.candidates`: `SELECT id, title, company, location, job_type, description FROM match_candidate_jobs($1, $2)`.
  - `saveScores`: one multi-row `INSERT INTO user_job_matches (user_id, job_id, score, match_reason, tech_stack, seniority, is_relevant, scored_at) VALUES … ON CONFLICT (user_id, job_id) DO UPDATE SET score, match_reason, tech_stack, seniority, is_relevant, scored_at = now()`; never names `is_bookmarked`/`is_applied`; no-op for an empty list.
  - `ScoreMatchesUseCase.execute`, in this order: no preferences → zeros; `candidates(userId, MATCH_CANDIDATE_LIMIT)` empty → zeros; only then `ai(userId)` (so a member with nothing to score never sees `ai-not-connected`); for each `batches(candidates, MATCH_BATCH_SIZE)`: `complete({ system, messages: [{ role: "user", content: user }], responseFormat: "json" })` → `parseScoringReply` → `null` adds the batch to `skipped`, else `saveScores` and count; errors from `complete` propagate after earlier batches are saved; `remaining = (await candidates(userId, 1)).length > 0`.
  - Ruling for the executor's ledger: the spec's "`enforceRateLimit` before each call" is already done inside `complete()` (`AiClient` throws `TooManyRequestsError` on our own limit); do not call it twice.
  - Route: `export const POST = withMiddlewares({ label: "matches.refresh", auth: "required", rateLimit: "matches.refresh" }, async ({ user }): Promise<MatchesRefreshResult> => getJobSearchModule().scoreMatches.execute(user.id))`, `dynamic = "force-dynamic"`, a header comment with the contract's status codes.
  - Composition: `scoreMatches: new ScoreMatchesUseCase(preferences, new PgMatchScoringRepository(), (id) => getIntegrationsModule().ai.clientForUser.execute(id))`.
- [ ] **Step 5: Run the tests and watch them pass**; then `pnpm test` (architecture: rate limits, validation, route auth, AI providers) and `pnpm test:integration` pass whole.
- [ ] **Step 6: Leave the change in the working tree.**

### Task 5: MCP tool `refresh_job_matches`

**Files:**
- Create: `src/backend/modules/mcp/tools/refresh-job-matches.tool.ts`
- Modify: `src/backend/modules/mcp/tools/index.ts` (add after `listJobMatches`)
- Modify: `src/frontend/modules/ai-assistants/lib/examples.ts` (`SUMMARIES` line)
- Test: `tests/integration/mcp/mcp.test.ts`

**Interfaces:**
- Consumes: `getJobSearchModule().scoreMatches` (Task 4).
- Produces: tool `{ name: "refresh_job_matches", title: "Refresh job matches", readOnly: false, group: "jobs", input: z.object({}) }` returning `MatchesRefreshResult`; description says it scores new jobs with the user's own AI key and to call `list_job_matches` afterwards. Summary line: `"Scores new jobs against your profile, with your own AI key."`

- [ ] **Step 1: Write the failing tests** in `mcp.test.ts`: add `"refresh_job_matches"` to the expected tool-name list (line ~34, sorted); `test("before preferences, refresh_job_matches scores nothing")` → `{ scored: 0, skipped: 0, remaining: false }`.
- [ ] **Step 2: Run and watch them fail**: `pnpm test:integration -- tests/integration/mcp/mcp.test.ts` → FAIL (tool missing).
- [ ] **Step 3: Implement** the tool with `defineTool` (pattern: `list-job-matches.tool.ts`), register it, add the summary.
- [ ] **Step 4: Run and watch them pass**; `pnpm test` (the `mcp-tools` architecture test and `examples.test.ts`) passes.
- [ ] **Step 5: Leave the change in the working tree.**

### Task 6: Dashboard: refresh on open, and a button

**Files:**
- Modify: `src/frontend/modules/job-search/api/job-search.api.ts` (`refreshMatches`)
- Modify: `src/frontend/modules/job-search/api/job-search.mutations.ts` (`useRefreshMatches`)
- Create: `src/frontend/modules/job-search/lib/unscored.ts`
- Create: `src/frontend/modules/job-search/components/refresh-matches.tsx`
- Modify: `src/frontend/modules/job-search/views/matches-view.tsx` (PageHeader `actions`)
- Modify: `src/frontend/modules/job-search/index.ts` (export `RefreshMatches`)
- Modify: `src/frontend/modules/dashboard/views/overview-view.tsx` (render it beside the jobs list)
- Test: `tests/unit/frontend/job-search/lib/unscored.test.ts`

**Interfaces:**
- Consumes: `MATCHES_REFRESH_API_PATH`, `MatchesRefreshResult` (Task 4).
- Produces: `refreshMatches(): Promise<MatchesRefreshResult>` (via `clientFetch` + `unwrap`, `method: "POST"`); `useRefreshMatches()`; `hasUnscored(jobs: Job[], sample: boolean): boolean`; `<RefreshMatches jobs={Job[]} sample={boolean} />`.

- [ ] **Step 1: Write the failing test**: `hasUnscored` is false for `sample: true`, false when every job has a score (including `0`), true when any job has `score: null`, false for `[]`.
- [ ] **Step 2: Run and watch it fail**: `pnpm test -- tests/unit/frontend/job-search/lib/unscored.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement**
  - `RefreshMatches` (client): on mount, if `hasUnscored`, run the mutation once (a `useRef` guard; this starts a save through TanStack Query, it does not load data, so it stays within the data-fetching rule). A "Refresh matches" button runs it on demand; pending label "Scoring…".
  - On success with `scored > 0`: `router.refresh()` (lists are server-loaded). With `remaining`: the button reads "Score more". With nothing scored and nothing remaining: no message.
  - On error: show `error.message`; when `error.code === "ai-not-connected"` add a link to `/dashboard/settings`.
- [ ] **Step 4: Run the test and watch it pass**; `pnpm test` (data-fetching architecture rule), `pnpm lint`, `tsc` clean.
- [ ] **Step 5: Browser check** (local mode: `AUTH_ENABLED=false SUPABASE_DB_URL="" DATABASE_URL=…_test ENCRYPTION_SECRET=… pnpm exec next dev -p 3100`, a seeded job and preferences, no key): `/dashboard/matches` shows the not-connected message with the settings link and no console errors; then stop the server, drop the database, remove `.playwright-mcp/`.
- [ ] **Step 6: Leave the change in the working tree.**

### Task 7: The jobs feed

**Files:**
- Create: `src/shared/contracts/jobs-feed.ts`
- Create: `src/backend/modules/job-board/domain/feed-cursor.ts`
- Create: `src/backend/modules/job-board/validation/jobs-feed-query-schema.ts`
- Create: `src/backend/modules/job-board/application/list-jobs-feed.use-case.ts`
- Modify: `src/backend/modules/job-board/domain/job-board.repository.ts`, `infrastructure/pg-job-board.repository.ts` (`feedPage`)
- Modify: `src/backend/modules/job-board/composition.ts` (`feed`)
- Create: `src/app/api/v1/(public)/jobs/feed/route.ts`
- Modify: `src/backend/shared/rate-limit/policies.ts` (`"jobs-feed"`), `tests/architecture/route-auth.test.ts` (public exception line), `.env.example` (`JOBS_FEED_ENABLED=`)
- Test: `tests/unit/backend/job-board/domain/feed-cursor.test.ts`, `tests/integration/job-board/jobs-feed.test.ts`

**Interfaces:**
- Consumes: `jobs.updated_at` and its index (Task 2).
- Produces:
  ```ts
  // contract
  export const JOBS_FEED_API_PATH = "/api/v1/jobs/feed";
  export interface FeedJob { title: string; company: string; location: string | null; jobType: "remote" | "onsite" | "hybrid" | null; description: string | null; applyUrl: string; salaryText: string | null; postedAtSource: string | null; techStack: string[]; seniority: "junior" | "mid" | "senior" | "lead" | null; isRelevant: boolean; isActive: boolean; externalId: string | null; scrapedAt: string | null; updatedAt: string; source: string | null /* sources.name */; countryCode: string | null; }
  export interface JobsFeedPage { jobs: FeedJob[]; next: string | null; }
  // domain
  export interface FeedPosition { updatedAt: string; id: string; }
  export function encodeFeedCursor(position: FeedPosition): string; // base64url of JSON
  export function decodeFeedCursor(cursor: string): FeedPosition | null;
  ```
  Query schema: `{ since?: string; limit: number (int, 1-500, default 200) }`, `since` refined with `decodeFeedCursor(...) !== null`. Policy `"jobs-feed": { limit: 30, windowSeconds: 60, by: "ip" }`.

- [ ] **Step 1: Write the failing unit tests**: encode/decode round trip; `decodeFeedCursor` returns `null` for `"garbage"`, for base64 of non-JSON, for JSON missing `id`, for a non-ISO `updatedAt` and for a non-UUID `id`.
- [ ] **Step 2: Write the failing integration tests** (`process.env.JOBS_FEED_ENABLED = "true"` in `before`, restored in `after`)
  - `"the feed lists jobs oldest change first, with source name and country code"`.
  - `"following next pages through every job exactly once"`: 5 jobs, `limit=2` → pages of 2, 2, 1, last `next === null`, ids unique.
  - `"inactive jobs are included"`: a job with `isActive: false` appears with `isActive: false`.
  - `"limit above 500 is 400 validation"`; `"a tampered cursor is 400 validation"` (Review Focus 4).
  - `"the feed is 404 when JOBS_FEED_ENABLED is not true"`.
- [ ] **Step 3: Run both and watch them fail** (`pnpm test -- tests/unit/backend/job-board/domain/feed-cursor.test.ts`; `pnpm test:integration -- tests/integration/job-board/jobs-feed.test.ts`) → module not found.
- [ ] **Step 4: Implement**
  - `feedPage(after: FeedPosition | null, limit)`: `WHERE (j.updated_at, j.id) > ($1, $2)` when `after` is set, `ORDER BY j.updated_at, j.id LIMIT $3 + 1` (the extra row decides `next`), joining `sources.name` and `regions.country_code`; no `is_active` filter. Descriptions pass through `sanitizeDescription` (`@/backend/shared/html/sanitize-description`, as the board uses).
  - Use case: `JOBS_FEED_ENABLED !== "true"` → throw `NotFoundError`; `next` = cursor of the last returned row when the extra row exists.
  - Route: `export const GET = withMiddlewares({ label: "jobs.feed", auth: "none", rateLimit: "jobs-feed", query: jobsFeedQuerySchema }, …)`; the route-auth exception reads `{ file: "src/app/api/v1/(public)/jobs/feed/route.ts", method: "GET", reason: "the jobs feed self-hosted installs import" }`.
- [ ] **Step 5: Run both and watch them pass**; `pnpm test` and `pnpm test:integration` pass whole.
- [ ] **Step 6: Leave the change in the working tree.**

### Task 8: Self-hosted import workflow and the docs

**Files:**
- Create: `deploy/n8n/import-jobak-feed.json`
- Create: `deploy/n8n/README.md`
- Create: `docs/technical/features/job-pipeline.md`
- Modify: `docs/technical/system/data-flow.md` (E2: jobs are written by n8n with `jobak_collector`; matches by `ScoreMatchesUseCase`), `docs/technical/backend/database.md` (026, 027, the role), `docs/README.md` or the features index if it lists features
- Test: `tests/architecture/n8n-workflows.test.ts`

**Interfaces:**
- Consumes: `get_feed_cursor()`, `set_feed_cursor(…)` (Task 2); `GET /api/v1/jobs/feed` and `JobsFeedPage` (Task 7).

- [ ] **Step 1: Write the failing test**: for every `deploy/n8n/*.json`: it parses; has a `scheduleTrigger` node set to every hour; every Postgres node uses a credential *reference* (`credentials.postgres.name`), never inline connection fields; the whole file matches none of `/password/i`, `/service_role/i`, `/sk-[a-z0-9]/i`, `/apify_api_/i`; the HTTP node's URL is built from a `JOBAK_FEED_URL` variable and ends in `/api/v1/jobs/feed`; it contains a stop after 10 pages.
- [ ] **Step 2: Run and watch it fail** (`pnpm test -- tests/architecture/n8n-workflows.test.ts`) → no workflow file.
- [ ] **Step 3: Write the workflow**: Schedule (hourly) → Postgres `SELECT * FROM get_feed_cursor()` → Code: build `since` (`encodeFeedCursor` logic inlined: base64url JSON of `{updatedAt, id}`, or none) → HTTP GET `{{$vars.JOBAK_FEED_URL}}/api/v1/jobs/feed?limit=200&since=…` → Code: map `source` to `sources.id` and `countryCode` to `regions.id` (lookups via two Postgres reads; unknown → null) → Postgres upsert into `jobs` on `apply_url` (all `FeedJob` fields; `is_active` from the feed) → Postgres `set_feed_cursor(last.updatedAt, last id from the decoded next)` → loop while `next` and pages < 10 → Postgres insert `collection_runs` (`collector = 'feed'`, `found`, `inserted`, `ok`, `detail`). On an HTTP error: log `ok = false` with the status and stop. `README.md`: import steps, the `jobak_collector` login user (`CREATE ROLE jobak_n8n LOGIN PASSWORD … IN ROLE jobak_collector`), the `JOBAK_FEED_URL` variable, and that the feed's job ids aren't kept (rows are keyed by `apply_url`).
- [ ] **Step 4: Run the test and watch it pass.**
- [ ] **Step 5: Docs**: `job-pipeline.md` covers the split (spec diagram, as a `<!-- diagram: job-pipeline-split -->` Mermaid block), the two migrations, the role, scoring, the feed, the self-host workflow and the owner's to-do list, linking the spec. Run `node docs/site/tools/build.mjs` → "links: all relative links and anchors resolve".
- [ ] **Step 6: Final gates**: `tsc` clean, `pnpm lint` 0 errors, `pnpm test`, `pnpm test:integration`, `pnpm build` (lists `/api/v1/matches/refresh` and `/api/v1/jobs/feed`). Leave everything in the working tree.
