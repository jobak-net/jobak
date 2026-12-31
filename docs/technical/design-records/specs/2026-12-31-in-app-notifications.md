# In-app notifications: new matching jobs

Status: accepted and built, 2026-12-31 (plan: [2026-12-31-in-app-notifications](../plans/2026-12-31-in-app-notifications.md)).

## Why

Jobs arrive in the shared pool all day (the collector, via n8n), but a member only finds out by opening Job matches and pressing Refresh. The bell in the top bar promises alerts and shows a dot that never means anything. This makes the bell tell the truth: *new jobs that match you have arrived since you last looked*.

## Goals

- The bell shows how many jobs matching the member's preferences arrived since they last opened it, and the latest few (title, company, location).
- Opening the bell marks them seen. The dot appears only when there is something new.
- One click takes them to Job matches to score them with Refresh.
- Settings → Notifications has one real switch, "New matching jobs" (on by default), saved per member. The preview banner goes.

## Non-goals

- No AI score in the notification: nothing scores in the background (option B, not chosen). The notification says the jobs *match your titles*, never that they're *strong* matches.
- No email, push, weekly digest or application reminders. The Settings previews for those are removed, not left as fake switches.
- No AI-key notification: Refresh is the only thing that scores, and the member already sees its error there. It comes back with background scoring.
- No MCP tool for now.

## Anti-goals

- A first visit must not say "1,240 new jobs": counting starts when the member first opens the dashboard with this feature.
- The bell must never disagree with Job matches about what "matching" means.
- Nothing may break production's older code on the shared database.

## Approaches

1. **Computed when asked (chosen).** Store one time per member, "last seen". The bell asks the API, which counts jobs with `created_at` after it that pass the same filter as `match_candidate_jobs` and aren't already in the member's matches. No scheduler, no fan-out, nothing written when jobs arrive. Cost: one indexed query per bell check (every 5 minutes and on window focus).
2. **A notifications table filled by a database trigger** on each new job: every insert loops over every member's preferences, inside the collector's write. Slows collection and scales with members × jobs. Rejected.
3. **A notifications table filled by a scheduled endpoint** after each collection run: needs a scheduler and a secret, and the n8n side would have to call it. More moving parts for the same result. It becomes worth it with background scoring (B), when there is a score to store.

## Design

- **Migration 034 (additive):** a table `notification_settings (user_id PK → users, new_matches BOOLEAN NOT NULL DEFAULT true, seen_at TIMESTAMPTZ, updated_at)`, and a SQL function `new_matching_jobs(p_user_id, p_since, p_limit)` that returns the count and the latest `p_limit` jobs. Its filter is `match_candidate_jobs`' filter (titles both ways, countries or remote or unknown region, work type, active and relevant), plus `created_at > p_since` and "not in `user_job_matches` for this member". The shared filter lives in one place: the plan decides whether 034 extracts it into a helper both functions call, or the integration tests pin the two to the same results.
- **Backend module `notifications`** (repository + use cases), through `withMiddlewares`, auth required, Zod-validated:
  - `GET /api/v1/notifications` → `{ newMatches: { enabled, count, since, latest: [{ id, title, company, location }] } }`. With no `seen_at` yet, it sets it to now and answers 0 (the anti-goal above). With the switch off, `enabled: false`, count 0, no query.
  - `POST /api/v1/notifications/seen` → `seen_at = now()`.
  - `PUT /api/v1/notifications/settings` `{ newMatches: boolean }`.
  - Contracts in `src/shared/contracts/notifications.ts`.
- **Frontend module `notifications`:** `notifications.api.ts` / `.queries.ts` / `.mutations.ts`; the bell panel moves out of `topbar.tsx` into the module.
  - The panel lists the count and the latest jobs, with a "See them in Job matches" link to `/dashboard/matches`.
  - Opening the panel marks them seen; the dot follows `count > 0`.
  - The query refetches every 5 minutes and on window focus.
  - Settings → Notifications uses the settings mutation.
- **Tests:** unit tests for the use cases (first visit, switch off, the count); integration tests for 034 and the routes against the test database, including the "agrees with `match_candidate_jobs`" case; architecture tests keep passing.
- **Docs:** a business flow update (dashboard / settings), `database.md`, `db/supabase/README.md` row for 034, rebuilt portal.

## Left to the builder

The panel's exact look within the dashboard's existing style, the `p_limit` (about 5), and how the shared filter is kept single (see Migration 034).
