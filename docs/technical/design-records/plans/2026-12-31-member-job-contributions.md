# Member job contributions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jobs a member finds on Find jobs elsewhere go into the shared `jobs` pool as `origin = 'member'`, seen by every signed-in member and hidden from the public.

**Architecture:** One additive migration (035) marks each job's origin, links the contributor, and gives every job a database-generated duplicate key. A new backend module `job-contributions` takes a site's results (`POST /api/v1/job-contributions`), drops what doesn't belong and inserts the rest. Duplicates are checked in SQL against that key, one row at a time in one transaction, so repeats within a request are caught the same way. The job board learns who is asking (`auth: "optional"`): signed out, it hides member jobs and counts them.

**Tech Stack:** Next 16 route handlers (`withMiddlewares`), Zod, `pg`, TanStack Query, node:test.

**Spec:** `docs/technical/design-records/specs/2026-12-31-member-job-contributions.md`

## Global Constraints

- Migration additive only; applies on plain Postgres after `db/postgres/000_supabase_compat.sql`.
- Every value goes into SQL as a placeholder; no SQL is built from input.
- `search.title` must be a catalogue title (`job_titles`), `search.country` one of the shared country codes, or `ValidationError`.
- At most 100 jobs a request (`JOB_CONTRIBUTION_MAX_JOBS = 100`); rate limit `job-contributions`: 120 an hour per user.
- Limits: site `^[a-z0-9-]{1,50}$`; title 1–200 (search) / 1–300 (job); company ≤ 200 or null; url absolute http(s) ≤ 2048; location ≤ 300; salary ≤ 200; postedAt ISO or null.
- A collected job is never changed by a contribution. The contributor is never shown or returned.
- Copy: consent "Jobs you find are added to Jobak's shared job pool, so other members see them too. Your name isn't shown."; result "Added N new jobs to the shared pool." (1 → "Added 1 new job…"); board "Members have found N more jobs. Sign in to see them."; label "Found by a member".
- Nothing writes to the shared database, n8n or the scraper repo from this plan; the CSV import script is written and tested, and run only with the owner's go-ahead.
- `jobs-full-stack-developer.csv` is never committed.

## Review Focus

1. A job with the same URL as a closed collected job: must stay closed and collected (ON CONFLICT … WHERE origin = 'member'). Test in Task 3.
2. A contributed job sent again: refreshed, not refused as its own duplicate (the duplicate check skips rows with the same URL). Test in Task 3.
3. A job with no country in its location: `country_code` null, and the duplicate check compares null to null (`IS NOT DISTINCT FROM`). Test in Task 3.
4. Arabic titles and companies: the duplicate key keeps non-ASCII letters (strips only `[:space:][:punct:]`), so two different Arabic titles don't share an empty key. Test in Task 1.
5. Reopening a saved search sends nothing; a failed contribution leaves the results untouched. Test in Task 5 (request builder skips resumed searches via `useCollection` only sending when `entryId` is unset; pure helper tested).

---

### Task 1: Migration 035

**Files:**
- Create: `db/supabase/035_member_job_contributions.sql`
- Test: `tests/integration/database/member-contributions.test.ts`

**Interfaces:**
- Produces: `jobs.origin`, `jobs.contributed_by`, `jobs.dedupe_key`; SQL function `job_dedupe_key(title TEXT, company TEXT) RETURNS TEXT IMMUTABLE`; `next_linkedin_posts` returning only `origin = 'collector'`.

- [ ] **Step 1: Write the failing test** — cases: existing rows default to `collector`; `origin = 'other'` is refused; `job_dedupe_key('Full-Stack Developer', 'Rawaj Inc.') = job_dedupe_key('full stack developer', 'RAWAJ')`; `job_dedupe_key('مطور ويب', 'شركة') <> job_dedupe_key('مطور تطبيقات', 'شركة')`; deleting the contributor's `users` row keeps the job with `contributed_by` null; `next_linkedin_posts(5)` never returns a member job.
- [ ] **Step 2: Run** `pnpm test:integration` filtered to the file. Expected: FAIL (column "origin" does not exist).
- [ ] **Step 3: Write the migration.** `job_dedupe_key` = `regexp_replace(lower(title), '[[:space:][:punct:]]+', '', 'g') || '|' || regexp_replace(regexp_replace(lower(company), '\m(inc|llc|ltd|gmbh|group|company|co)\M', ' ', 'g'), '[[:space:][:punct:]]+', '', 'g')`, `LANGUAGE sql IMMUTABLE PARALLEL SAFE`. Column `dedupe_key TEXT GENERATED ALWAYS AS (job_dedupe_key(title, company)) STORED`; index `idx_jobs_dedupe (dedupe_key, country_code) WHERE is_active`. Board index: `idx_jobs_board_public (created_at DESC) WHERE is_active AND is_relevant AND origin = 'collector'` (checked with EXPLAIN). `next_linkedin_posts` re-created from 022 with `AND j.origin = 'collector'`, keeping 028's grants.
- [ ] **Step 4: Run** the test. Expected: PASS, and `migrations.test.ts` still PASS.

### Task 2: Shared country list and contract

**Files:**
- Create: `src/shared/countries/country-codes.ts` (moved from `src/frontend/modules/job-collection/config/country-codes.ts`, which is deleted; the 7 importers updated), export from `src/shared/countries/index.ts`
- Create: `src/shared/contracts/job-contributions.ts`
- Modify: `src/shared/contracts/job-board.ts`

**Interfaces:**
- Produces: `COUNTRY_CODES: readonly string[]`, `countryLabel(code)` from `@/shared/countries`.
- Produces: `JOB_CONTRIBUTIONS_API_PATH = "/api/v1/job-contributions"`, `JOB_CONTRIBUTION_MAX_JOBS = 100`, `ContributedJob { title; company: string | null; location: string | null; url; postedAt: string | null; salary: string | null }`, `JobContributionRequest { search: { title; country }; site; jobs: ContributedJob[] }`, `JobContributionResult { received: number; added: number }`.
- Produces: `PublicJobCard` gains `foundByMember: boolean`; `JobBoardPage` gains `hiddenMemberJobs: number`; the contract header lists the 401 on `{slug}`.

- [ ] **Step 1:** Move the file, update imports, run `pnpm exec tsc --noEmit`. Expected: no errors (the job-board additions fail compile until Task 4; add them in Task 4 instead if that's simpler — ruling in the ledger).

### Task 3: Backend module `job-contributions`

**Files:**
- Create: `src/backend/modules/job-contributions/domain/relevance.ts` — `sharesTitleWord(searchTitle: string, jobTitle: string): boolean`
- Create: `src/backend/modules/job-contributions/domain/country.ts` — `countryFromLocation(location: string | null, code: string): string | null`
- Create: `src/backend/modules/job-contributions/domain/contribution-rules.ts` — `keepable(job: ContributedJob, searchTitle: string, now: Date): boolean` (company present, not older than 30 days, shares a title word) and `workplaceOf(job): "remote" | null`
- Create: `src/backend/modules/job-contributions/domain/job-contributions.repository.ts` — port `JobContributionsRepository { add(rows: NewMemberJob[]): Promise<number> }`, `NewMemberJob { title; company; location; url; postedAt: Date | null; salary; countryCode: string | null; jobType: "remote" | null; site; contributedBy }`, plus port `TitleCatalogue { isTitle(title: string): Promise<boolean> }`
- Create: `src/backend/modules/job-contributions/application/contribute-jobs.use-case.ts` — `ContributeJobsUseCase.execute(userId: string, request: JobContributionRequest): Promise<JobContributionResult>`
- Create: `src/backend/modules/job-contributions/infrastructure/pg-job-contributions.repository.ts`
- Create: `src/backend/modules/job-contributions/validation/job-contribution-schema.ts`, `composition.ts`, `index.ts`
- Create: `src/app/api/v1/(jobs)/job-contributions/route.ts`
- Modify: `src/backend/shared/rate-limit/policies.ts` — `"job-contributions": { limit: 120, windowSeconds: 3600, by: "user" }`
- Test: `tests/unit/backend/job-contributions/domain/*.test.ts`, `tests/unit/backend/job-contributions/validation/job-contribution-schema.test.ts`, `tests/integration/job-contributions/job-contributions.test.ts`

**Rules decided here:**
- Title words: lower-case, `full-stack`/`fullstack` → `full stack`, `front-end`→`frontend`, `back-end`→`backend`, split on non-letters/digits, drop words under 3 letters and the seniority words `senior sr junior jr lead principal staff head chief intern trainee mid level entry associate`.
- Country: true when the location contains the country's English or Arabic name (`Intl.DisplayNames` "en"/"ar") or a main city from a table for the 22 markets in `@/shared/countries` (e.g. EG: Cairo, Giza, Alexandria, New Cairo, 6th of October, Sheikh Zayed, Mansoura, Tanta, Ismailia, Port Said, Suez, Luxor, Aswan, القاهرة, الجيزة, الإسكندرية), whole-word, case-insensitive.
- Insert, one statement per job in one transaction, `INSERT … SELECT … WHERE NOT EXISTS (active job with the same job_dedupe_key($title,$company), same country (IS NOT DISTINCT FROM) and a different apply_url) ON CONFLICT (apply_url) DO UPDATE SET scraped_at = now(), is_active = true WHERE jobs.origin = 'member' RETURNING (xmax = 0) AS inserted`; `region_id` = `(SELECT id FROM regions WHERE country_code = $cc)`, `source_id` = `(SELECT id FROM sources WHERE name = $site)`.

- [ ] **Step 1: Unit tests** — relevance: "Full Stack Developer" keeps "Senior Fullstack Engineer" and "Software Developer", drops "Data Scientist"; "مطور" search keeps nothing English. Country: ("Cairo, Egypt","EG")→"EG", ("San Francisco, CA","EG")→null, ("القاهرة","EG")→"EG", (null,"EG")→null. Rules: no company dropped; 31 days old dropped; undated kept. Schema: 101 jobs refused, `javascript:` url refused, site `Bad Site` refused, country `ZZ` refused.
- [ ] **Step 2: Run** `pnpm test`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement the domain, schema, use case.
- [ ] **Step 4: Integration tests** (`call` the route): answers `{received, added}`; a collected job with the same URL is untouched (origin, is_active false stays false); same URL contributed again → `added: 0`, `scraped_at` moved; a copy of a collected job under another URL dropped; a repeat inside one request added once; a title outside the catalogue → 400; null-country duplicates dropped.
- [ ] **Step 5: Run** `pnpm test` and `pnpm test:integration`. Expected: PASS.

### Task 4: Job board readers

**Files:**
- Modify: `src/backend/modules/job-board/domain/job-board.repository.ts`, `infrastructure/pg-job-board.repository.ts`, `application/list-job-board.use-case.ts`, `application/get-job-board-job.use-case.ts`, `composition.ts` (VERSION 3)
- Modify: `src/app/api/v1/(public)/job-board/route.ts`, `[slug]/route.ts` → `auth: "optional"`
- Test: `tests/integration/job-board/member-jobs.test.ts`, `tests/integration/job-board/jobs-feed.test.ts`

**Interfaces:**
- `JobBoardRepository.list(filters, page, viewer: Viewer)` → `{ jobs, total, hiddenMemberJobs }`; `findBySlug(slug)` → `(PublicJob & { origin: "collector" | "member" }) | null`; `Viewer = { signedIn: boolean }`.
- `ListJobBoardUseCase.execute(query, viewer)`; `GetJobBoardJobUseCase.execute(slug, viewer)` throws `UnauthorizedError` for a member job when signed out.
- Feed: `WHERE j.origin = 'collector'`.

- [ ] **Step 1: Tests** — through the use cases (auth is off in tests): signed out excludes the member job and `hiddenMemberJobs` counts it under the same filters; signed in includes it with `foundByMember: true`; slug signed out → `UnauthorizedError`, signed in → the job; feed omits it.
- [ ] **Step 2–4:** fail, implement, pass.

### Task 5: Frontend

**Files:**
- Modify: `src/frontend/modules/onboarding/index.ts` (export `TitleSearch`)
- Modify: `src/frontend/modules/job-collection/components/search-form.tsx` (title from `TitleSearch`, one title), `hooks/use-search-form.ts`, `views/job-collection-view.tsx` (consent line, result line)
- Create: `src/frontend/modules/job-collection/api/job-contributions.api.ts` (`contributeJobs(request): Promise<JobContributionResult>`), `api/job-contributions.mutations.ts` (`useContributeJobs()`), `lib/contribution-request.ts` (`contributionFor(search: SearchInput, site: string, jobs: CollectedJob[]): JobContributionRequest | null`), `lib/contribution-note.ts` (`contributionNote(added: number): string | null`)
- Modify: `hooks/use-collection.ts` — on `fetched` with jobs, for a new search only, send; sum `added`; expose `contributed`.
- Modify: `src/frontend/modules/job-board/components/job-card.tsx`, `views/job-detail-view.tsx` (label), `views/job-board-view.tsx` + `src/app/(public)/jobs/page.tsx` (count line, sign-in link back to the same board URL), `lib/job-lookup.ts` (`{ kind: "members-only" }` on 401), `src/app/(public)/jobs/[slug]/page.tsx` (redirect to `/login?redirect_url=/jobs/<slug>`), `api/job-board.loader.ts` (empty page fallback carries `hiddenMemberJobs: 0`)
- Test: `tests/unit/frontend/job-collection/lib/contribution-request.test.ts`, `contribution-note.test.ts`, `tests/unit/frontend/job-board/lib/job-lookup.test.ts` (401 → members-only), job card render test for the label.

- [ ] Steps: tests first, watch fail, implement, `pnpm test`, `pnpm lint`, `pnpm exec tsc --noEmit`.

### Task 6: Docs, privacy, import script

**Files:**
- Modify: privacy view ("Tools that run in your browser" + date), `docs/technical/operations/pre-production.md` (legal list), business docs 14/05/06/01, `docs/technical/system/database.md`, `data-flow.md` E5, the API guide, an operations note with the removal SQL.
- Create: `scripts/db/contribute-csv.ts` — `pnpm tsx scripts/db/contribute-csv.ts <csv> <user-id> <title> <country>`: reads the export (BOM-safe, quoted CSV), batches by site in 100s, calls `getJobContributionsModule().contribute.execute`, prints received/added. Refuses to run without `--yes`.
- [ ] Run `node docs/site/tools/build.mjs`, `pnpm test`, `pnpm lint`, `pnpm build` (placeholder Clerk keys). Expected: all pass.
