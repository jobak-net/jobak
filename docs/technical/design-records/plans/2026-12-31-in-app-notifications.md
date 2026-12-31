# In-app notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The dashboard bell shows how many jobs matching the member arrived since they last opened it, and Settings → Notifications has one real, saved switch.

**Architecture:** Computed when asked: migration 034 adds `notification_settings` (switch + last-seen time) and `new_matching_jobs(user, since)`, a SQL function with `match_candidate_jobs`' filter. A backend `notifications` module answers three routes; a frontend `notifications` module gives the topbar its bell and Settings its switch, through TanStack Query.

**Tech Stack:** Next 16 App Router, `withMiddlewares` + Zod, `pg` via `@/backend/shared/database`, TanStack Query, node:test.

**Spec:** `docs/technical/design-records/specs/2026-12-31-in-app-notifications.md`

## Global Constraints

- Additive only: production's older code shares the database (no change to existing tables or functions).
- 034 must apply on plain Postgres after `db/postgres/000_supabase_compat.sql`; the table gets RLS on and `REVOKE ALL … FROM anon, authenticated`, like `user_cvs` (025).
- "Matching" = `match_candidate_jobs` (012): titles both ways, worldwide / no countries / remote / unknown region / a chosen country, work type (`on-site` → `onsite`), `is_active AND is_relevant`.
- Copy says the jobs *match your titles*; never "strong", never a score.
- Frontend never imports `src/backend`; modules import each other only through `index.ts`; types come from `src/shared/contracts/notifications.ts`.
- Preview list size: 5 (`NEW_MATCHES_PREVIEW_LIMIT`). Bell refetch: every 5 minutes and on window focus.
- Commit only when the user asks.

## Review Focus

1. Switching notifications back on after weeks off: count from the moment it's switched on, not a burst of everything since the old last-seen time.
2. A member with no saved preferences: `new_matching_jobs` returns nothing (as `match_candidate_jobs` does), and the bell says nothing new.
3. A job already in the member's matches (scored or bookmarked) never counts as new.
4. Opening the bell marks things seen, but the open panel keeps showing what it opened with; the dot clears once it closes.
5. Another member's last-seen time or switch never affects this member's answer.

Each line has its test in Task 1 or Task 2 (marked "RF n").

---

### Task 1: Migration 034

**Files:**
- Create: `db/supabase/034_notifications.sql`
- Modify: `db/supabase/README.md` (row for 034)
- Test: `tests/integration/database/notifications.test.ts`

**Interfaces:**
- Produces: table `notification_settings (user_id UUID PK REFERENCES users(id) ON DELETE CASCADE, new_matches BOOLEAN NOT NULL DEFAULT true, seen_at TIMESTAMPTZ, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`; function `new_matching_jobs(p_user_id UUID, p_since TIMESTAMPTZ) RETURNS SETOF jobs`: plpgsql, `STABLE`, not `SECURITY DEFINER`, `SET search_path = public`, `REVOKE ALL … FROM PUBLIC, anon, authenticated`. Rows: `match_candidate_jobs`' filter **without** its limit and "not scored" clause, plus `j.created_at > p_since` and `NOT EXISTS (any user_job_matches row for p_user_id and j.id)`, ordered `j.created_at DESC`.

- [ ] **Step 1: Write the failing tests** (seed with `seedJob`, preferences through `PUT /api/v1/preferences` with `VALID_PREFERENCES`, the local owner's id from `users`):
  - `agrees with match_candidate_jobs`: seed a matching remote "Software Developer", a non-matching "Chef", an onsite "Software Developer" (work type excludes it), an inactive one; `new_matching_jobs(owner, '-infinity')` ids equal `match_candidate_jobs(owner, 1000)` ids as sets.
  - `only jobs first seen after since`: one job with `created_at = now() - interval '2 hours'`, one now; `since = now() - interval '1 hour'` returns only the second.
  - `skips jobs already in the member's matches` (RF 3): a `user_job_matches` row with `is_bookmarked = true` and no score removes it.
  - `no preferences, no rows` (RF 2): a `createUser` user returns 0 rows.
  - `the settings table refuses the browser roles`: `has_table_privilege('anon', 'notification_settings', 'SELECT')` is false.
- [ ] **Step 2: Run** `pnpm test:integration` → the new file fails (`relation "notification_settings" does not exist` / function missing).
- [ ] **Step 3: Write `034_notifications.sql`**: header comment in the style of 032, re-runnable (`IF NOT EXISTS`, `CREATE OR REPLACE`), preference parsing copied from 012 with a comment naming 012 as the twin, RLS + revoke, `NOTIFY pgrst, 'reload schema'`, a Verify block. README row.
- [ ] **Step 4: Run** `pnpm test:integration` → all pass; `pnpm test` (definer-functions architecture test) passes.

### Task 2: Contract, backend module, routes

**Files:**
- Create: `src/shared/contracts/notifications.ts`
- Create: `src/backend/modules/notifications/{index.ts,composition.ts}`, `domain/notification.repository.ts`, `application/{get-notifications,mark-notifications-seen,save-notification-settings}.use-case.ts`, `infrastructure/pg-notification.repository.ts`, `validation/notification-settings-schema.ts`
- Create: `src/app/api/v1/(account)/notifications/route.ts` (GET), `…/notifications/seen/route.ts` (POST), `…/notifications/settings/route.ts` (PUT)
- Test: `tests/unit/backend/notifications/application/get-notifications.test.ts`, `tests/unit/backend/notifications/application/save-notification-settings.test.ts`, `tests/integration/notifications/notifications.test.ts`

**Interfaces:**
- Consumes: Task 1's table and function.
- Produces (contract):
  ```ts
  export const NEW_MATCHES_PREVIEW_LIMIT = 5;
  export interface NewMatchJob { id: string; title: string; company: string; location: string } // location "" when none
  export interface NewMatchesNotice { enabled: boolean; count: number; since: string | null; latest: NewMatchJob[] }
  export interface NotificationsResponse { newMatches: NewMatchesNotice }
  export interface NotificationSettings { newMatches: boolean }
  export interface NotificationsSeen { seenAt: string }
  export const NOTIFICATIONS_API_PATH = "/api/v1/notifications";
  export const NOTIFICATIONS_SEEN_API_PATH = "/api/v1/notifications/seen";
  export const NOTIFICATIONS_SETTINGS_API_PATH = "/api/v1/notifications/settings";
  ```
- Produces (port): `NotificationRepository { state(userId): Promise<{ newMatches: boolean; seenAt: Date | null }>` (defaults `{ true, null }` with no row); `markSeen(userId): Promise<Date>` (upsert `seen_at = now()`); `save(userId, newMatches: boolean, resetSeen: boolean): Promise<void>` (upsert; `resetSeen` also sets `seen_at = now()`); `newMatches(userId, since: Date, limit: number): Promise<{ count: number; latest: NewMatchJob[] }>` (`count(*) OVER ()` over `new_matching_jobs`, `LIMIT`) `}`.
- Produces (module): `getNotificationsModule(): { get: GetNotificationsUseCase; markSeen: MarkNotificationsSeenUseCase; saveSettings: SaveNotificationSettingsUseCase }`, versioned global cache as in `applications/composition.ts`.

- [ ] **Step 1: Write the failing unit tests** against an in-memory fake repository:
  - `GetNotificationsUseCase`: switch off → `{ enabled: false, count: 0, latest: [] }` and `newMatches` never called; no `seenAt` → calls `markSeen`, answers `count: 0` and `since` = the returned time (first visit); with `seenAt` → passes it and `NEW_MATCHES_PREVIEW_LIMIT` to `newMatches`, answers its count and latest, `since` = `seenAt` ISO.
  - `SaveNotificationSettingsUseCase` (RF 1): off → on calls `save(user, true, true)`; on → on calls `save(user, true, false)`; on → off calls `save(user, false, false)`; answers `{ newMatches }`.
- [ ] **Step 2: Run** `pnpm test` → fails (modules missing).
- [ ] **Step 3: Implement** the contract, port, three use cases, Pg repository, schema (`z.object({ newMatches: z.boolean() }) satisfies z.ZodType<NotificationSettings>`), composition, index, and the three routes (`auth: "required"`, labels `notifications.get` / `notifications.seen` / `notifications.settings`, `export const dynamic = "force-dynamic"`).
- [ ] **Step 4: Run** `pnpm test` → passes, architecture tests included.
- [ ] **Step 5: Write the integration tests** (routes in-process with `call`):
  - first GET answers `enabled: true, count: 0`, and a row now exists with `seen_at` set;
  - after moving `seen_at` back an hour and seeding two matching jobs and one "Chef": `count: 2`, `latest` newest first with title/company/location;
  - POST `/seen` then GET → `count: 0`;
  - PUT `{ newMatches: false }` → GET `enabled: false`; PUT `{ newMatches: "yes" }` → 400;
  - RF 1: off, seed a job dated an hour ago, back on → `count: 0`;
  - RF 5: another `createUser` member's row with `seen_at` far in the past and `new_matches = false` doesn't change the owner's answer.
- [ ] **Step 6: Run** `pnpm test:integration` → all pass.

### Task 3: Frontend module, bell and Settings switch

**Files:**
- Create: `src/frontend/modules/notifications/index.ts`, `api/notifications.api.ts`, `api/notifications.queries.ts`, `api/notifications.mutations.ts`, `hooks/use-notification-bell.ts`, `lib/bell-copy.ts`, `components/notification-bell.tsx`, `components/new-matches-switch.tsx`
- Modify: `src/frontend/modules/dashboard/components/shell/topbar.tsx` (bell block → `<NotificationBell />`, doc comment), `src/frontend/modules/settings/components/settings-panels.tsx` (notifications tab and companion), `src/frontend/modules/settings/views/settings-view.tsx` (drop the `preview` banner), `src/frontend/modules/settings/index.ts` comment
- Test: `tests/unit/frontend/notifications/lib/bell-copy.test.ts`

**Interfaces:**
- Consumes: Task 2's contract and paths.
- Produces: `fetchNotifications(): Promise<NotificationsResponse>`, `markNotificationsSeen(): Promise<NotificationsSeen>`, `saveNotificationSettings(s: NotificationSettings): Promise<NotificationSettings>` (all through `clientFetch` + `unwrap`); `NOTIFICATIONS_QUERY_KEY = ["notifications"]`; `useNotifications()` (refetchInterval 5 min, refetchOnWindowFocus); `useMarkNotificationsSeen()`; `useSaveNotificationSettings()` (invalidates the key); `index.ts` exports `NotificationBell`, `NewMatchesSwitch`, `useNotifications`.
- `lib/bell-copy.ts`: `newMatchesHeadline(count: number): string` → `"Nothing new since you last looked"` (0), `"1 new job matches your titles"`, `"12 new jobs match your titles"`; `hasNews(notice: NewMatchesNotice | undefined): boolean` → `enabled && count > 0`; `jobLine(job: NewMatchJob): string` → `"Acme · Dubai"`, or `"Acme"` when location is empty.

- [ ] **Step 1: Write the failing unit test** for `bell-copy.ts` with the exact strings above, including `hasNews(undefined) === false` and `hasNews({ enabled: false, count: 3, … }) === false`.
- [ ] **Step 2: Run** `pnpm test` → fails (module missing).
- [ ] **Step 3: Implement** `bell-copy.ts`, then the api / queries / mutations files.
- [ ] **Step 4: Implement `useNotificationBell()`** → `{ open: boolean; toggle(): void; close(): void; shown: NewMatchesNotice | undefined; dot: boolean }`. On open with news, keep a snapshot of the notice for the panel (RF 4) and call mark-seen; on close, invalidate the key so the dot follows the fresh answer. Escape and a click outside close it.
- [ ] **Step 5: Implement `NotificationBell`**: the button (`aria-label="Notifications"`, `aria-expanded`), the dot only when `dot`; the panel in the existing style:
  - headline from `newMatchesHeadline`;
  - up to 5 jobs (title, `jobLine`);
  - a "See them in Job matches" link to `/dashboard/matches` that closes the panel;
  - when `enabled` is false, "Notifications are off" with a link to `/dashboard/settings?tab=notifications`;
  - while loading or on error, a quiet one-liner.
- [ ] **Step 6: Implement `NewMatchesSwitch`** (one card in the tab's existing card style, `Toggle`, label "New matching jobs", hint "When jobs that match your titles, places and work type arrive. Shown on the bell."), and wire Settings:
  - `NOTIFICATIONS` / `NotificationId` / the preview state go;
  - tab summary "On" / "Off" from `useNotifications`;
  - copy `{ title: "What should Jobak tell you about?", description: "Updates show on the bell at the top of your dashboard." }`;
  - the companion shows one example bell item ("12 new jobs match your titles"), faded when off.
  - `Toggle` is exported from the module that already defines it, or the switch takes it as a prop: no `shared` → module import.
- [ ] **Step 7: Run** `pnpm test`, `pnpm lint`, `pnpm exec tsc --noEmit` → pass, 0 lint errors.

### Task 4: Docs and full verification

**Files:**
- Modify: `docs/business/18-settings-and-account.md`, `docs/business/05-job-matches.md` (the bell), `docs/technical/backend/database.md` (table + function), spec status → accepted
- Run: `node docs/site/tools/build.mjs`

- [ ] **Step 1:** Update the docs (what members see, and the table/function with their twin 012).
- [ ] **Step 2: Run** `node docs/site/tools/build.mjs` → "all relative links and anchors resolve".
- [ ] **Step 3: Run** the full gate: `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`, `pnpm test:integration`, and the build with placeholder Clerk keys and blank `SENTRY_AUTH_TOKEN` → all pass.
