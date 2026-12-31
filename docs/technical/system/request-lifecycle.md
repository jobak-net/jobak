# Request lifecycle

How a request travels through Jobak, in the three shapes the code actually has:

1. **[R1 — An API request](#r1-an-api-request-through-withmiddlewares)**: any call to `/api/v1/*`, from the browser or the frontend's own server.
2. **[R2 — A server-rendered dashboard page](#r2-a-server-rendered-dashboard-page)**: the page's server component fetches the API over HTTP, then renders.
3. **[R3 — A client mutation](#r3-a-client-mutation-writing-a-cover-letter)** and **[R4 — a client query](#r4-a-client-query-job-title-type-ahead)**: TanStack Query in the browser.

The important architectural fact: **the frontend never imports the backend.** Even on the server, a page reaches data by an HTTP request to its own `/api/v1/*` routes (`serverFetch`). The ESLint config enforces this (`eslint.config.mjs`), and the extracted graph confirms it: **0** imports from frontend files into `src/backend/`.

**Related:** [Application lifecycle](application-lifecycle.md) · [Function call chains](../backend/call-chains.md) · [Error handling](error-handling.md) · [Authentication](authentication-flow.md) · [Back to overview](../README.md)

---

## R1. An API request through `withMiddlewares`

**What it shows:** one call to a protected API route, from the network to the JSON response. **Starts:** an HTTP request to `/api/v1/preferences`. **Ends:** a `no-store` JSON response.

Every route handler (all 33 handlers in 31 files under `src/app/api/v1/`) is `withMiddlewares(options, handler)` from `src/backend/shared/http/middlewares/with-middlewares.ts`. The extractor verified this: the only unwrapped handlers are in the catch-all `src/app/api/[[...slug]]/route.ts`, which answers a JSON 404 for unknown API paths.

<!-- diagram: request-api-sequence -->
```mermaid
sequenceDiagram
    autonumber
    participant C as Caller (browser or serverFetch)
    box rgb(243,244,246) Infrastructure
    participant P as proxy (src/proxy.ts)
    participant R as route.ts PUT
    participant EH as withErrorHandler
    participant AU as withAuthentication
    participant RL as withRateLimit
    participant VA as withValidation
    end
    box rgb(237,233,254) Business logic
    participant UC as UpdatePreferencesUseCase
    end
    box rgb(220,252,231) Persistence
    participant RP as PgPreferencesRepository
    participant DB as Postgres
    end

    C->>P: PUT /api/v1/preferences (cookie, JSON body)
    P->>P: clerkMiddleware reads the session, redirectRetired, captureReferral
    P->>R: NextResponse.next()
    R->>EH: run(ctx) — chain built with reduceRight
    EH->>AU: try next(ctx)
    AU->>AU: getAuthModule().getCurrentUser.execute()
    alt auth "required" and no user
        AU-->>EH: throw UnauthorizedError
    end
    AU->>RL: next({ ...ctx, user })
    Note over RL: only when the route names a rateLimit policy
    RL->>VA: getRateLimiter().enforce(policy, subject), then next(ctx)
    VA->>VA: content-type must be JSON (415), zod safeParse (400)
    VA->>UC: handler({ user, body }) → getPreferencesModule().update.execute(user.id, body)
    UC->>UC: parsePreferences, validateForCompletion, titles.resolve
    UC->>RP: save(userId, draft, { completeOnboarding: false })
    RP->>DB: INSERT … ON CONFLICT (user_id) DO UPDATE
    DB-->>RP: ok
    RP-->>UC: void
    UC-->>VA: { ok: true, preferences }
    VA-->>RL: json(result) — Cache-Control: no-store
    RL-->>EH: adds RateLimit-Limit / -Remaining / -Reset when counted
    EH-->>C: 200 JSON
    Note over EH,C: any thrown BaseError → { error, code, detail? } + its status. Anything else → logged, 503
```

**Decisions and conditions**

- Middleware order is fixed: **error handler → authentication → rate limit → validation → handler**. Authentication runs before the rate limit so a `by: "user"` policy can count the user; the rate limit runs before validation so malformed requests count too.
- The user id always comes from the session, never from the body or URL. Every repository query is scoped by `user.id`.
- A body must be `application/json`. That's also the CSRF guard: a cross-site form can't send that content type without a CORS preflight, and these routes never approve one.
- A handler returns plain data (sent as a 200 JSON response) or a `Response` for anything else. To fail, it **throws** ([error handling](error-handling.md)).
- Two routes (`onboarding`, `preferences`) call `revalidatePath("/dashboard", "layout")` after a successful save, so server-rendered dashboard data is fresh on the next navigation.

### Every API endpoint

| Method & path | Auth | Rate limit | Validated input | Use case (module) | Called from (frontend) |
|---|---|---|---|---|---|
| `GET /api/v1/me` | none (looks up itself) | — | — | `account.status` → `GetAccountStatusUseCase` | `resolveDashboardAccess`, `resolveOnboardingAccess` (server) |
| `GET /api/v1/preferences` | required | — | — | `preferences.get` | `loadPreferencesForm`, `loadOnboardingQuestions`, `loadAiSetup`, `loadCvReviewPage`, `loadJobCollectionPage` (server) |
| `PUT /api/v1/preferences` | required | — | body `jobPreferenceSchema` | `preferences.update` | `savePreferences` → `useSavePreferences` |
| `POST /api/v1/onboarding` | required | — | body `jobPreferenceSchema` | `preferences.completeOnboarding` | `saveOnboarding` → `useSaveOnboarding` |
| `GET /api/v1/onboarding/setup-steps/[step]` | required | — | params `{ step }` + `isSetupStepId` | `jobSearch.runSetupStep` | `fetchSetupStep` (`preparing-screen.tsx`) |
| `GET /api/v1/ai-settings` | required | — | — | `integrations.ai.getSettings` | `loadAiSettings`, `resolveOnboardingAccess` (server) |
| `PUT /api/v1/ai-settings` | required | — | body `aiModelSchema` | `ai.setModel` | `setAiModel` → `useSetAiModel` |
| `PUT /api/v1/ai-settings/key` | required | `ai-settings.key` 10/min | body `aiKeySchema` | `ai.connectKey` | `connectAiKey` → `useConnectAiKey` (onboarding + Settings) |
| `DELETE /api/v1/ai-settings/key/[provider]` | required | — | params `aiProviderParamsSchema` | `ai.removeKey` | `removeAiKey` → `useRemoveAiKey` |
| `PUT /api/v1/ai-settings/preferred` | required | — | body `preferredProviderSchema` | `ai.setPreferred` | `setPreferredAiProvider` |
| `GET /api/v1/applicant` | required | — | — | `applicant.get` | `loadApplicant` (server) |
| `PUT /api/v1/applicant/name` | required | `applicant` 30/min | body `applicantNameSchema` | `applicant.setName` | `saveApplicantName` → `useSaveApplicantName` |
| `POST /api/v1/applicant/cvs` | required | `applicant` | body `saveCvSchema` | `applicant.saveCv` | `saveCv` → `useSaveCv` |
| `DELETE /api/v1/applicant/cvs/[id]` | required | `applicant` | params `cvIdParamsSchema` | `applicant.deleteCv` | `deleteCv` → `useDeleteCv` |
| `GET /api/v1/referrals` | required | — | — | `referrals.invite` | `loadReferralInvite` (server) |
| `POST /api/v1/referrals/claim` | optional | `referrals.claim` 10/min | cookie `jobak_ref` | `referrals.claim` | `ReferralClaim` (`useClaimReferral` → `clientFetch`) |
| `POST /api/v1/ai-tools/cover-letter` | required | `ai-tools.cover-letter` 6/min | body `coverLetterSchema` | `aiTools.coverLetter` | `writeCoverLetter` → `useWriteCoverLetter` |
| `POST /api/v1/ai-tools/cv-review` | required | `ai-tools.cv-review` 6/min | body `cvReviewSchema` | `aiTools.cvReview.review` | `reviewCv` → `useReviewCv` |
| `POST /api/v1/ai-tools/cv-review/improve` | required | `ai-tools.cv-review` (shared) | body `cvImproveSchema` | `aiTools.cvReview.improve` | `improveCv` → `useImproveCv` |
| `POST /api/v1/ai-tools/cv-tailor/analyze` | required | `ai-tools.cv-tailor` 6/min | body `cvFitSchema` | `aiTools.cvTailor.analyze` | `analyzeCvFit` → `useAnalyzeCvFit` |
| `POST /api/v1/ai-tools/cv-tailor` | required | `ai-tools.cv-tailor` (shared) | body `cvTailorSchema` | `aiTools.cvTailor.tailor` | `tailorCv` → `useTailorCv` |
| `POST /api/v1/ai-tools/hr-email` | required | `ai-tools.hr-email` 10/min | body `hrEmailSchema` | `aiTools.hrEmail` | `writeHrEmail` → `useWriteHrEmail` |
| `GET /api/v1/ai-tools/skills/[skill]` | required | — (GitHub calls count `skills-github`) | params `skillParamsSchema` | `aiTools.skills.list` | `load<Tool>Page` loaders (server) |
| `GET /api/v1/ai-tools/skills/[skill]/versions/[version]` | required | — | params `skillVersionParamsSchema` | `aiTools.skills.get` | `fetchSkillVersion` → `useSkillVersion` |
| `GET /api/v1/jobs` | required | — | — | `jobSearch.listUserJobs` | `loadJobs` (server) |
| `PUT /api/v1/jobs/[jobId]/bookmark` | required | — | params `jobIdParamsSchema`, body `jobBookmarkSchema` | `jobSearch.setBookmark` | `setBookmark` → `useSetBookmark` |
| `GET /api/v1/applications` | required | — | — | `applications.list` | `loadApplications` (server) |
| `PUT /api/v1/applications/[jobId]` | required | — | params `applicationParamsSchema`, body `applicationMoveSchema` | `applications.move` | `moveApplication` → `useMoveApplication` |
| `DELETE /api/v1/applications/[jobId]` | required | — | params `applicationParamsSchema` | `applications.remove` | `removeApplication` → `useRemoveApplication` |
| `GET /api/v1/notifications` | required | — | — | `notifications.get` | `fetchNotifications` → `useNotifications` (bell, Settings) |
| `POST /api/v1/notifications/seen` | required | — | — | `notifications.seen` | `markNotificationsSeen` → `useMarkNotificationsSeen` |
| `PUT /api/v1/notifications/settings` | required | — | body `notificationSettingsSchema` | `notifications.settings` | `saveNotificationSettings` → `useSaveNotificationSettings` |
| `GET /api/v1/job-fields` | none | — | — | `jobCatalogue.listFields` | `loadOnboardingQuestions`, `loadPreferencesForm` (server) |
| `GET /api/v1/job-titles` | required | `job-titles` 120/min | query `jobTitleSearchSchema` | `jobCatalogue.search` | `searchJobTitles` → `useJobTitleSearch` |
| `GET /api/v1/job-board` | none | `job-board` 120/min per IP | query `jobBoardQuerySchema` | `jobBoard.list` | `loadJobBoard` (server) |
| `GET /api/v1/job-board/[slug]` | none | `job-board` | params `jobSlugParamsSchema` | `jobBoard.get` | `loadJobBoardJob` (server) |
| `GET /api/v1/talent` | none | `talent` 60/min per IP | — | `talent.listPublic` | `loadTalent` (server) |
| `POST /api/v1/feedback` | optional | `feedback` 3/min | body `feedbackSchema` | `feedback.submit` | `sendFeedback` → `useSendFeedback` |
| `POST /api/v1/webhooks/clerk` | none (signature) | — | raw body, Svix signature | `auth.syncUser` | Clerk's servers |
| any `/api/*` without a route | — | — | — | — (JSON 404, `src/app/api/[[...slug]]/route.ts`) | — |

Route files live at `src/app/api/v1/(<group>)/<path>/route.ts`. The groups are `(account)`, `(ai-tools)`, `(integrations)`, `(jobs)` and `(public)`. Validation schemas live in `src/backend/modules/<module>/validation/`. Policies are defined in `src/backend/shared/rate-limit/policies.ts`.

---

## R2. A server-rendered dashboard page

**What it shows:** the full request for `GET /dashboard`, including the API self-calls. **Starts:** a browser navigation. **Ends:** HTML streamed to the browser.

<!-- diagram: request-page-sequence -->
```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    box rgb(219,234,254) Frontend (server components)
    participant L as (protected)/layout.tsx
    participant G as resolveDashboardAccess (React cache)
    participant PG as dashboard/page.tsx
    participant SF as serverFetch
    end
    box rgb(243,244,246) Backend over HTTP
    participant API as /api/v1/* (withMiddlewares)
    end

    B->>L: GET /dashboard (proxy ran first)
    L->>G: await resolveDashboardAccess()
    G->>SF: serverFetch(ACCOUNT_API_PATH)
    SF->>API: GET {origin}/api/v1/me (forwards cookie, x-forwarded-for)
    API-->>SF: 200 { user, onboarded } or 401 or 503
    alt 401 unauthorized
        G-->>B: redirect /login
    else onboarded is false
        G-->>B: redirect /onboarding
    else failed (503 / network)
        L-->>B: render LoadFailed (retry button)
    end
    L->>PG: render children inside DashboardShell
    par Promise.all in the page
        PG->>G: requireDashboardUser() — cache hit, no second /me call
        PG->>SF: loadJobs() → GET /api/v1/jobs
        PG->>SF: loadAiSettings() → GET /api/v1/ai-settings
        PG->>SF: loadApplicant() → GET /api/v1/applicant
    end
    SF->>API: 3 parallel HTTP requests (each through proxy and withMiddlewares)
    API-->>SF: JSON per shared contract (src/shared/contracts/*)
    PG-->>B: OverviewView(firstName, jobs, sample, aiConnected, cvSaved)
    Note over PG: loadJobs falls back to SAMPLE_JOBS (sample = true) on failure or empty
```

**Notes**

- `serverFetch` (`src/frontend/shared/api/server-fetch.ts`) targets `API_BASE_URL`, or this deployment's own origin derived from `x-forwarded-host` / `host`. It forwards the visitor's `cookie` (so Clerk sees the session) and `x-forwarded-for` (so per-IP rate limits count the visitor, not the server).
- **Cost of this design:** one dashboard view makes 4 internal HTTP round trips. Each one runs the proxy, Clerk's session check and a `users` lookup. That's the price of keeping the frontend deployable apart from the backend; see [observations](../README.md#6-critical-observations).
- Loaders never throw for a failed fetch. They return `null`, an empty list or sample data, and `serverFetch` logs the failure with the prefix `[server-fetch]`.

---

## R3. A client mutation: writing a cover letter

**What it shows:** a user action in the browser, all the way to the AI provider and back to a re-render. **Starts:** clicking a provider in the picker dialog. **Ends:** the letter rendered, or an error message under the form.

<!-- diagram: request-mutation-sequence -->
```mermaid
sequenceDiagram
    autonumber
    actor U as User
    box rgb(219,234,254) Browser
    participant V as CoverLetterTool (component)
    participant H as useCoverLetter (hook)
    participant M as useWriteCoverLetter (useGenericMutation)
    participant A as writeCoverLetter (cover-letter.api.ts)
    participant CF as clientFetch
    end
    box rgb(243,244,246) API
    participant RT as POST /api/v1/ai-tools/cover-letter
    end
    box rgb(237,233,254) Backend
    participant UC as WriteCoverLetterUseCase
    end
    box rgb(255,237,213) External
    participant AI as AI provider (user's key)
    end

    U->>V: picks a provider in ProviderPickerDialog
    V->>H: writeWith(provider)
    H->>M: write.mutate({ provider, applicant, job, tone }, { onSuccess, onError })
    M->>A: mutationFn(request)
    A->>CF: clientFetch(COVER_LETTER_API_PATH, { method: "POST", body })
    CF->>RT: fetch same-origin, credentials, no-store
    RT->>UC: withMiddlewares (auth required, rate limit "ai-tools.cover-letter", zod coverLetterSchema)
    UC->>AI: draft, then sentence-by-sentence revision (see function-call-chains C3)
    AI-->>UC: completions
    UC-->>RT: CoverLetterResponse
    RT-->>CF: 200 JSON
    CF-->>A: { kind: "ok", data }
    A-->>M: unwrap(result) → data (or throws ApiError)
    alt success
        M-->>H: onSuccess(response)
        H->>H: setResult, setLetter, close picker, rememberInputs() → useSaveApplicantName / saved.remember
        H-->>V: re-render with the letter
    else ApiError (e.g. 409 ai-not-connected, 429 rate-limited)
        M-->>H: onError(error)
        H->>H: setError(errorMessageOf(error)) — the shared message for the code
        H-->>V: re-render with the error
    end
```

**Notes**

- Mutations are never retried (`queryClientConfig.mutations.retry = false` in `src/frontend/shared/api/query-config.ts`).
- The browser runs the same posting scan as the server (`scanJobPosting` from `src/shared/ai-tools`) to warn about hidden text before sending.
- The request carries a `provider` the user picked from their connected providers. The server re-checks that the user holds a key for it (`CreateAiClientForUserUseCase`, 409 otherwise). This differs from the AGENTS.md wording ("the frontend never names a provider"); see [observations](../README.md#6-critical-observations).

---

## R4. A client query: job-title type-ahead

**What it shows:** a debounced `useQuery`, from keystrokes to the catalogue table. **Starts:** typing in the Roles step. **Ends:** a suggestion list.

<!-- diagram: request-query-flow -->
```mermaid
flowchart LR
    typing["Typing in the titles step<br/><i>onboarding/questions/steps/titles/title-search/*</i>"]:::fe
    debounce["useDebouncedValue<br/><i>src/frontend/shared/hooks/use-debounced-value.ts</i>"]:::fe
    query["useJobTitleSearch(q, field)<br/><i>onboarding/api/job-catalogue.queries.ts</i><br/>disabled below MIN length"]:::fe
    api["searchJobTitles<br/><i>onboarding/api/job-catalogue.api.ts</i><br/>clientFetch + unwrap"]:::fe
    route["GET /api/v1/job-titles?q&field<br/><i>src/app/api/v1/(jobs)/job-titles/route.ts</i><br/>auth required · rateLimit job-titles · zod query"]:::infra
    uc["SearchTitlesUseCase<br/><i>job-catalogue/application/job-catalogue.use-cases.ts</i><br/>parseTitleQuery → words or []"]:::logic
    repo["PgJobCatalogueRepository.search<br/><i>job-catalogue/infrastructure/pg-job-catalogue.repository.ts</i>"]:::db
    table[("job_titles<br/>trigram index on title")]:::db
    cache["TanStack cache<br/>key [path, q, field], staleTime 30 s"]:::fe

    typing --> debounce --> query --> api --> route --> uc --> repo --> table
    table -- "JobTitleMatch[]" --> query
    query --> cache

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

Queries retry up to twice on 5xx or network failures, and never on 4xx (`smartRetry`).
