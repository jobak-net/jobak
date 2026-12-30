# Applications tracker

`/dashboard/applications` follows the jobs Jobak found a member through five stages: Saved, Applied, Interviewing, Offer, Closed. The overview's applications summary reads the same data.

Design: [`docs/technical/design-records/specs/2026-12-30-applications-tracker.md`](../design-records/specs/2026-12-30-applications-tracker.md).
Business flow: [15. Application tracker](../../business/15-application-tracker.md).

## The data

Applications live on `user_job_matches`, the member's row for a job (migration `032_application_stages.sql`):

| Column | Meaning |
|---|---|
| `is_bookmarked` | the bookmark; a bookmarked job with no stage is **Saved** |
| `application_stage` | `applied`, `interviewing`, `offer`, `closed`, or NULL |
| `is_applied` | true while a stage is set |
| `applied_at` | the first time a stage was set; kept when the card moves back |
| `stage_changed_at` | the last move |

A card is any row with `is_bookmarked` or a stage. The board joins `jobs` without filtering on `is_active`, so an application outlives its posting. Every query is scoped by `user_id`.

<!-- diagram: applications-tracker -->
```mermaid
flowchart LR
    page["/dashboard/applications<br/>loadApplications()"]:::fe --> get["GET /api/v1/applications"]:::be
    board["ApplicationsBoard<br/>useApplicationsBoard"]:::fe --> put["PUT /api/v1/applications/[jobId]"]:::be
    board --> del["DELETE /api/v1/applications/[jobId]"]:::be
    get --> repo["PgApplicationRepository"]:::be
    put --> repo
    del --> repo
    repo --> ujm[("user_job_matches ⨝ jobs")]:::db

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef be fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef db fill:#fef3c7,stroke:#d97706,color:#78350f
```

## The API

Contract: `src/shared/contracts/applications.ts` (`APPLICATION_STAGES`, `nextStage`, `Application`, `applicationApiPath`).

| Route | Does | Answers |
|---|---|---|
| `GET /api/v1/applications` | the member's cards, most recently moved first | `Application[]` |
| `PUT /api/v1/applications/[jobId]` | sets the stage (`{ stage }`); `saved` clears the stage and bookmarks the job | the stored `Application` |
| `DELETE /api/v1/applications/[jobId]` | clears the stage and the bookmark | `{ removed: true }`, also when there was nothing to clear |

400 `validation` for a non-uuid id or an unknown stage; 404 `not-found` when moving a job that doesn't exist (the foreign key, `23503`). PUT sets rather than steps, so a repeated request leaves the same answer.

Backend: `src/backend/modules/applications/` (use cases `list`, `move`, `remove`; port `ApplicationRepository`; `PgApplicationRepository`; schemas in `validation/`).

## The page

- `src/app/(protected)/dashboard/applications/page.tsx` starts `loadApplications()` and passes the promise to `ApplicationsView`, which reads it with `use()` inside `<Suspense>` (the empty columns show meanwhile). A failed read is an empty board, like `loadJobs`.
- `useApplicationsBoard` holds the cards. A move or removal shows at once (`lib/board.ts`: `moveCard`, `removeCard`); the server's card then replaces it (`replaceCard`), or a refusal puts it back as the server last had it (`restoreCard`) and shows the API's message. A card's requests go one after another (`lib/card-requests.ts`), so two quick moves are stored in the order they were made, only the last answer is shown, and a failure rolls back to the last stored card rather than to a move that was never saved.
- A card: the title links to the posting; a stage menu (native `<select>`), "Move on" to the next stage, and × to remove.
- The overview (`/dashboard`) loads the same list: `countByStage` feeds the stage bars, and "Applications" counts the cards past Saved.

## Tests

- `tests/unit/shared/contracts/applications.test.ts`: stage order, `nextStage`, the path.
- `tests/unit/backend/applications/application/move-application.test.ts`: the move use case on a fake repository.
- `tests/unit/frontend/applications/lib/board.test.ts`: moves, rollback, counts and the "moved" label.
- `tests/unit/frontend/applications/lib/card-requests.test.ts`: one card's requests in order, other cards in parallel, rollback to the stored card when requests fail.
- `tests/integration/applications/applications.test.ts` (`pnpm test:integration`): bookmark to board, moves and the applied time, unbookmarking a staged job, back to Saved then unbookmarked, DELETE, an inactive posting, ordering, another member's rows, 404 and 400. Each test starts from an empty board (`user_job_matches` cleared after each).
