# Applications Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/dashboard/applications` and the overview show the member's own jobs in five stored stages.

**Architecture:** A stage column on `user_job_matches` (migration 032), a new backend `applications` module behind three routes, a shared contract, and the existing frontend `applications` module switched from sample data to a server-loaded promise plus mutations.

**Tech Stack:** Next 16 App Router, Postgres (`queryOne` / `query` from `@/backend/shared/database`), Zod, TanStack Query, Node's test runner.

**Spec:** `docs/technical/design-records/specs/2026-12-30-applications-tracker.md`

## Global Constraints

- Stages, in order: `saved`, `applied`, `interviewing`, `offer`, `closed`. Labels: Saved, Applied, Interviewing, Offer, Closed.
- Stored: `application_stage` ∈ {`applied`, `interviewing`, `offer`, `closed`} or null; Saved = `is_bookmarked` with null stage.
- `is_applied` = stage is not null; `applied_at` = first time a stage was set, never cleared; `stage_changed_at` = every move.
- A job with a stage stays listed whatever `is_bookmarked` says. Moving to `saved` sets `is_bookmarked = true`. DELETE clears stage and bookmark.
- Unknown job → 404 `not-found` (FK `23503`); bad stage or non-uuid id → 400 `validation`.
- Project rules in AGENTS.md: routes via `withMiddlewares`, schemas in `validation/` tied with `satisfies`, frontend reaches the backend only over HTTP, tests in `tests/`.
- The migration must also apply on plain Postgres after `db/postgres/000_supabase_compat.sql`.

## Review Focus

1. Unbookmarking (existing `PUT /jobs/[jobId]/bookmark`) a job that has a stage leaves it on the board (Task 2 integration test).
2. Moving back to Saved then removing the bookmark takes it off the board (Task 2 integration test).
3. A failed move in the browser puts the card back where it was and shows the API's message (Task 3 unit test on the pure helper).
4. A job whose posting has expired (inactive in `jobs`) still shows: the application outlives the listing (Task 2 integration test).
5. Another member's rows never appear (every query scoped by `user_id`; Task 2 integration test with a second user, if the test support offers one, else ruled and noted).

---

### Task 1: Contract, stages, migration

**Files:**
- Create: `src/shared/contracts/applications.ts`, `db/supabase/032_application_stages.sql`
- Modify: `src/shared/contracts/index.ts` (if it re-exports), `db/supabase/README.md` (row)
- Test: `tests/unit/shared/contracts/applications.test.ts`

**Interfaces — Produces:**
- `APPLICATION_STAGES = ["saved","applied","interviewing","offer","closed"] as const`; `type ApplicationStage`
- `nextStage(stage: ApplicationStage): ApplicationStage | null` (null after `closed`)
- `interface Application { jobId: string; title: string; company: string; location: string; link: string; stage: ApplicationStage; stageChangedAt: string | null; appliedAt: string | null }`
- `interface ApplicationMove { stage: ApplicationStage }`; `interface ApplicationRemoval { removed: true }`
- `APPLICATIONS_API_PATH = "/api/v1/applications"`; `applicationApiPath(jobId: string): string`

- [ ] **Step 1:** tests: `nextStage("saved") === "applied"`, `nextStage("offer") === "closed"`, `nextStage("closed") === null`; `applicationApiPath("a b")` encodes the id.
- [ ] **Step 2:** run `pnpm test` → fails (module missing).
- [ ] **Step 3:** write the contract and migration 032 (two `ADD COLUMN IF NOT EXISTS`, the CHECK, a partial index on `user_id` where `is_bookmarked OR application_stage IS NOT NULL`), header in the house style.
- [ ] **Step 4:** `pnpm test` → pass.

### Task 2: Backend module and routes

**Files:**
- Create: `src/backend/modules/applications/{index.ts,composition.ts}`, `domain/application.repository.ts`, `application/{list-applications,move-application,remove-application}.use-case.ts`, `infrastructure/pg-application.repository.ts`, `validation/{application-move-schema,application-params-schema}.ts`
- Create routes: `src/app/api/v1/(jobs)/applications/route.ts` (GET), `src/app/api/v1/(jobs)/applications/[jobId]/route.ts` (PUT, DELETE), labels `applications.list` / `applications.move` / `applications.remove`, `auth: "required"`
- Test: `tests/integration/applications/applications.test.ts`; `tests/unit/backend/applications/move-application.test.ts` (fake repository)

**Interfaces — Produces:** `ApplicationRepository { list(userId): Promise<Application[]>; move(userId, jobId, stage): Promise<Application>; remove(userId, jobId): Promise<void> }`; `getApplicationsModule(): { list, move, remove }`.

- [ ] **Step 1:** integration tests (written, run by the owner: Docker is off here):
  - bookmark a job → GET lists it as `saved`;
  - PUT `applied` → `stage` applied, `appliedAt` set; PUT `interviewing` → `appliedAt` unchanged, `stageChangedAt` later;
  - unbookmark through the bookmark route → still listed, still `interviewing`;
  - PUT `saved` then unbookmark → not listed; DELETE → not listed, and the job's `bookmarked` is false in `GET /jobs`;
  - an inactive job with a stage is still listed;
  - unknown uuid → 404 `not-found`; stage `"hired"` → 400; non-uuid id → 400.
- [ ] **Step 2:** unit test with a fake repository: `move` passes the stage through and returns the repository's card.
- [ ] **Step 3:** run `pnpm test` → the unit test fails; `pnpm exec tsc --noEmit` lists the missing modules.
- [ ] **Step 4:** implement. `move` is one upsert: `saved` → stage null, `is_bookmarked` true; otherwise stage set, `is_applied` true, `applied_at = COALESCE(applied_at, now())`; always `stage_changed_at = now()`; then read the card back joined with `jobs`. `list` orders by `COALESCE(stage_changed_at, created_at) DESC`.
- [ ] **Step 5:** `pnpm test` (unit + architecture) and `tsc` → pass.

### Task 3: The board and the overview

**Files:**
- Create: `src/frontend/modules/applications/api/{applications.api.ts,applications.mutations.ts,applications.loader.ts}`, `src/frontend/modules/applications/server.ts`, `hooks/use-applications-board.ts`, `lib/board.ts`, `config/stages.ts` (labels and colours, moved from the mocks)
- Modify: `components/applications-board.tsx`, `views/applications-view.tsx`, `index.ts`; `src/app/(protected)/dashboard/applications/page.tsx` (start `loadApplications()`, pass the promise); `src/app/(protected)/dashboard/page.tsx` and `src/frontend/modules/dashboard/views/overview-view.tsx` (real counts); `src/frontend/shared/mocks/dashboard.ts` (drop `SAMPLE_APPLICATIONS`, `APPLICATION_STAGES`, `Application*` once unused)
- Test: `tests/unit/frontend/applications/lib/board.test.ts`

**Interfaces — Consumes:** Task 1's contract. **Produces:** `loadApplications(): Promise<Application[]>` (empty list on a failed read, like `loadJobs`); `moveCard(cards, jobId, stage, now): Application[]`; `removeCard(cards, jobId): Application[]`.

- [ ] **Step 1:** tests for `moveCard` (moves one card, sets `stageChangedAt`, leaves the others) and `removeCard`; the rollback is "keep the previous array", asserted through the hook's pure reducer if one is extracted.
- [ ] **Step 2:** run → fails. **Step 3:** implement; the board reads the promise with `use()` inside `<Suspense>`, holds cards in state, mutations via `useGenericMutation`, optimistic update and rollback with `error.message` shown. Empty state links to `/dashboard` matches. Overview: counts per stage and total from `loadApplications()`; remove the "sample" note.
- [ ] **Step 4:** `pnpm test`, `pnpm lint`, `tsc` → pass.

### Task 4: Docs

- [ ] `docs/business/15-application-tracker.md` (what members can do now), a new `docs/technical/features/applications-tracker.md` (data, API, page), `docs/technical/backend/database.md` / `job-pipeline.md` migration list if they list migrations, the API reference's route list; `node docs/site/tools/build.mjs` passes; `pnpm test` passes.
