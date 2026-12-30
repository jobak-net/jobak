# Applications tracker

Approved 2026-12-30.

## Why

`/dashboard/applications` is a preview on sample data: cards move but nothing is saved, and the overview's pipeline counts are sample numbers too. Members need to follow the jobs Jobak found them from saved to an answer.

## Goals

- The board shows the member's own jobs: every bookmarked job, and every job they moved past Saved.
- Five stages: Saved, Applied, Interviewing, Offer, Closed. Every move is stored.
- The overview's pipeline counts and Applications number are real.

## Non-goals

- Jobs from outside Jobak (the owner chose: only jobs Jobak found).
- Notes on cards; an MCP tool to move applications (easy to add later).

## Approaches

| Approach | Trade-off |
|---|---|
| Saved and Applied only, on the existing `is_bookmarked` / `is_applied` | no migration, but no interview, offer or closed stages |
| **A stage column on `user_job_matches` (chosen)** | one migration; the five-column board the page was designed for |
| A separate `applications` table | room for jobs from outside Jobak, which is out of scope |

## Design

- **Migration `032`**: `user_job_matches.application_stage` (`applied`, `interviewing`, `offer`, `closed`, or null) and `stage_changed_at`. `is_applied` follows the stage (true when set); `applied_at` keeps the first time it was set.
- **Saved** is bookmarked with no stage. A job with a stage stays on the board even if its bookmark is removed. Moving back to Saved clears the stage and bookmarks the job.
- **API** (contract `@/shared/contracts/applications`): `GET /api/v1/applications` (the cards); `PUT /api/v1/applications/[jobId]` with `{ stage }`; `DELETE /api/v1/applications/[jobId]` clears the stage and the bookmark. An unknown job is 404.
- **Backend**: a new `applications` module (use cases, repository port, Postgres repository, validation).
- **Page**: the real cards, loaded on the server; "Move on" and a menu to pick a stage or remove; optimistic moves rolled back with the API's message on failure; an empty state pointing to the matches; no "Preview" label, no "Add application" button, no notes.
- **Overview**: pipeline counts and the Applications number from the same data.

## Left to the builder

Component split inside the applications module, the menu's exact look (follow the dashboard's existing controls), the empty-state wording.
