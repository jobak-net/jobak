# Error handling

How a failure travels from where it happens to what the user reads. The design rests on one rule: **error codes and the words users see live in one file shared by both sides**, `src/shared/errors/error-codes.ts`. The backend throws an exception that carries a code; the response carries the code; the frontend turns the code back into the same message. No screen writes its own wording for an API error.

**Related:** [Request lifecycle](request-lifecycle.md) · [Function call chains](../backend/call-chains.md) · [Database flow](../backend/database.md) · [Back to overview](../README.md)

---

## H1. Backend: from `throw` to response

**What it shows:** what happens to anything thrown inside a route. **Starts:** a `throw` in a route, use case, repository or adapter. **Ends:** a JSON error response.

<!-- diagram: errors-backend -->
```mermaid
flowchart TD
    thrown(["throw — from a route, use case, repository, adapter or middleware"]):::err
    eh["withErrorHandler(label) — the outermost middleware<br/><i>src/backend/shared/http/middlewares/with-error-handler.ts</i>"]:::infra
    rethrow{"Next control flow?<br/>(redirect, notFound…)<br/>unstable_rethrow"}:::infra
    base{"instanceof BaseError?<br/><i>src/backend/shared/exceptions/base/base-error.ts</i>"}:::err
    known(["status = error.status, headers = error.headers (Retry-After)<br/>body { error: ERROR_MESSAGES[code], code, detail? }"]):::err
    log["console.error('[api] <label> failed', error)<br/>reportError → Sentry, tagged with the label and user id (when set up)"]:::err
    unknown(["503 { error: ERROR_MESSAGES['service-unavailable'], code: 'service-unavailable' }<br/>no stack, path or SQL reaches the client"]):::err
    passthrough(["rethrown to Next"]):::infra

    thrown --> eh --> rethrow
    rethrow -- "yes" --> passthrough
    rethrow -- "no" --> base
    base -- "yes" --> known
    base -- "no: pg error, TypeError, Clerk error…" --> log --> unknown

    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

**Why 503 and not 500 for unknown errors:** an unexpected failure here is almost always the database or an upstream service, and the frontend reads 503 as "couldn't tell", never as "signed out". (`InternalServerError`, 500, is thrown only for bugs we can name: an unknown provider id, an empty AI request, a provider refusing our request shape.)

### The exception catalogue

All in `src/backend/shared/exceptions/types/`. Each extends `BaseError` and sets `status` and `code`; the constructor's argument becomes `detail`, a developer note that is never shown to users.

| Exception | Status | Code | Thrown in (verified) |
|---|---|---|---|
| `ValidationError` | 400 | `validation` | `with-validation.ts` (bad JSON, schema mismatch naming the field); `clerk.identity-webhook.ts` (bad signature) |
| `UnauthorizedError` | 401 | `unauthorized` | `with-authentication.ts`; `me/route.ts`; `referrals/claim/route.ts` |
| `ForbiddenError` | 403 | `forbidden` | **nowhere** (no roles exist) |
| `NotFoundError` | 404 | `not-found` | 4 routes (setup step, referrals ×2 when auth is off, webhook when auth is off); `skill.use-cases.ts` ×4; `applicant.use-cases.ts` ×2; `ai-settings.use-cases.ts` ×2 (no preferences row); `get-job-board-job.use-case.ts`; `pg-bookmark.repository.ts` (FK `23503`) |
| `UnsupportedMediaTypeError` | 415 | `unsupported-media-type` | `with-validation.ts` (body not JSON) |
| `AiNotConnectedError` | 409 | `ai-not-connected` | `ai-settings.use-cases.ts` ×4 (`clientForUser`, `setPreferred`) |
| `AiKeyRejectedError` | 422 | `ai-key-rejected` | `integrations/ai/infrastructure/http.ts` (401/403, or Gemini's 400) |
| `AiModelUnavailableError` | 422 | `ai-model-unavailable` | `http.ts` (model retired or not found) |
| `TooManyRequestsError` | 429 + `Retry-After` | `rate-limited` | `rate-limiter.ts`; `pg-feedback.repository.ts` (flood trigger, SQLSTATE `23514`) |
| `AiProviderLimitedError` | 429 | `ai-provider-limited` | `http.ts` (provider 429, with its `retry-after`) |
| `InternalServerError` | 500 | `internal` | `ai-client.factory.ts` ×2, `base-ai-client.ts`, `http.ts` (provider refused our request) |
| `ServiceUnavailableError` | 503 | `service-unavailable` | `http.ts` ×4 (timeout, unreachable, 5xx, non-JSON); all 6 AI tool use cases (cut off / unusable reply); `github-skill.repository.ts` ×2 |

**Database errors** are not wrapped generically. A `pg` error propagates as-is to `withErrorHandler`, which logs it and answers 503. Two repositories translate specific SQLSTATEs first: `23503` (FK violation) → `NotFoundError` in the bookmark repository, and `23514` from the flood trigger → `TooManyRequestsError` in the feedback repository. `transaction()` rolls back on any throw; a failed `ROLLBACK` is logged `[db] rollback failed` and the original error is the one rethrown.

**Validation errors** come from three layers, each with its own shape:

1. zod in `withValidation` → `ValidationError` (400) with `detail` such as `Invalid body — job.title: Too small`.
2. Business rules that refuse as **data**, not as an exception: onboarding and preferences answer `200 { ok: false, stepId, message }` so the UI can jump back to the step.
3. DB `CHECK` constraints as the last line of defence; a violation would surface as a logged 503.

---

## H2. Frontend: from response to screen

**What it shows:** how a failed response becomes a message, a redirect or a fallback. **Starts:** `serverFetch` / `clientFetch`. **Ends:** what the user sees.

<!-- diagram: errors-frontend -->
```mermaid
flowchart TD
    resp(["HTTP response or network failure"]):::infra
    fr["failureFrom / networkFailure / malformedSuccess<br/><i>src/frontend/shared/api/fetch-result.ts</i><br/>reads body.code; falls back to a code per status"]:::infra
    kinds{"FetchResult.kind"}:::infra
    ok(["{ kind: 'ok', data }"]):::fe

    subgraph server["On the server (loaders, guards)"]
        guard["guards: unauthorized → redirect /login<br/>failed → LoadFailed"]:::fe
        loaders["loaders: failed → null / [] / SAMPLE_JOBS<br/>logged '[server-fetch] …'"]:::fe
    end
    subgraph client["In the browser (TanStack Query)"]
        unwrap["unwrap(result) → throw ApiError(code, status)<br/><i>src/frontend/shared/api/query-config.ts</i>"]:::err
        retry{"smartRetry: 4xx → no retry<br/>5xx / network → up to 2 more<br/>mutations → never"}:::infra
        onError["onError → setError(errorMessageOf(error))<br/>= ERROR_MESSAGES[code]"]:::err
        ui(["message under the form / in the panel"]):::fe
    end

    resp --> fr --> kinds
    kinds -- "ok" --> ok
    kinds -- "unauthorized / failed" --> guard
    kinds -- "unauthorized / failed" --> loaders
    kinds -- "unauthorized / failed" --> unwrap --> retry --> onError --> ui

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

- `FetchResult` has three kinds: `ok`, `unauthorized` (kept apart because it means "go sign in", never "retry"), and `failed` (any other status, `status: null` + code `network` when there was no response, or `internal` for a 2xx that isn't JSON).
- `ApiError.message` is always `ERROR_MESSAGES[code]`. `errorMessageOf(anything)` gives that message for an `ApiError`, and the generic `internal` message for anything else.
- **Browser-only integrations have their own error types**, worded per screen: `ApifyError` with `kind` (`job-collection/lib/apify-client.ts`, with its own `retryApify`), `LiveKitSetupError` (`interview-prep/lib/livekit-settings.ts`), `CvFileError` (`ai-tools/shared/lib/read-cv-file.ts`).

### What users read (the shared messages)

| Code | Message (`src/shared/errors/error-codes.ts`) |
|---|---|
| `validation` | Something in that request isn't valid. |
| `unauthorized` | Your session has ended. Sign in again. |
| `forbidden` | You don't have access to that. |
| `not-found` | That doesn't exist. |
| `unsupported-media-type` | That request couldn't be read. |
| `rate-limited` | That's a lot at once. Give it a moment and try again. |
| `ai-key-rejected` | Your AI provider didn't accept that key. Check it, or create a new key and add it again. |
| `ai-model-unavailable` | Your AI provider no longer offers that model. Pick another one in Settings, under AI provider. |
| `ai-not-connected` | Your AI isn't connected. Add your key in Settings, under AI provider. |
| `ai-provider-limited` | Your AI provider is limiting requests on your key. Give it a minute and try again. |
| `service-unavailable` | Couldn't do that right now. Try again in a moment. |
| `internal` | Something went wrong on our side. Try again. |
| `network` | Couldn't reach Jobak. Check your connection and try again. |

---

## H3. Error boundaries and not-found pages

<!-- diagram: errors-boundaries -->
```mermaid
flowchart TD
    render(["A server component throws while rendering"]):::err
    dash{"inside /dashboard/*?"}:::infra
    dashErr["src/app/(protected)/dashboard/error.tsx<br/>logs '[dashboard] page failed' → LoadFailed onRetry={retry}<br/>(keeps the dashboard shell)"]:::err
    rootErr["src/app/error.tsx<br/>logs '[app] page failed' → 'Something went wrong',<br/>Try again (retry) · Go to homepage · digest reference"]:::err
    layoutErr(["root layout itself throws"]):::err
    global["src/app/global-error.tsx<br/>own html and body, inline styles (can't rely on the app),<br/>logs '[app] root layout failed'"]:::err
    nf["src/app/not-found.tsx — notFound() and unknown pages<br/>e.g. /jobs/[slug] when the job API is unreachable (a 404 job goes to /jobs?closed=1)"]:::fe
    api404["src/app/api/[[...slug]]/route.ts<br/>unknown /api/* → JSON 404 (not the HTML page)"]:::infra

    render --> dash
    dash -- "yes" --> dashErr
    dash -- "no" --> rootErr
    layoutErr --> global

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

In this version of Next, error components receive `retry` (not the older `reset`); that's what all three use (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md`). `LoadFailed` (`src/frontend/shared/components/load-failed.tsx`) calls `retry` when given one, otherwise `router.refresh()`.

---

## H4. Deliberate soft failures (fail open or degrade)

Several paths catch an error on purpose and carry on. They're all intentional and commented in the code, but they're where a real problem can hide, so they're listed together here:

| Where | What fails | What happens instead | Logged as |
|---|---|---|---|
| `RateLimiter.consume` (`backend/shared/rate-limit/rate-limiter.ts`) | the rate-limit store (DB) | the call is **allowed** | `[rate-limit] couldn't count …` |
| `RateLimiter` sweep | `sweep_rate_limits()` | ignored (fire and forget) | `[rate-limit] sweep failed` |
| `RunSetupStepUseCase` | any step | `{ ok: false, message }`, setup carries on | `[setup] step … failed` |
| `fetchSetupStep` (frontend) | the request | never rejects: "skipped" with the shared message | — |
| `GetReferralInviteUseCase` | listing referrals | code shown, list `null` | `[referrals] list failed` |
| `ListFieldsUseCase` | DB | last good copy | — |
| `GitHubSkillRepository.manifest` | GitHub | last good manifest | `[skills] re-reading … failed` |
| `WriteCoverLetterUseCase.revise` (and the other tools' polish passes) | the second AI pass | the draft is kept | `[cover-letter] …` |
| `completeWithRetry` | provider 429 with a short wait | one retry after the wait | `[<tool>] … throttled the call` |
| `loadJobs` (frontend) | `/api/v1/jobs` failed **or empty** | `SAMPLE_JOBS`, `sample: true` (the UI shows a preview notice) | `[server-fetch]` (failures only) |
| `loadJobBoardJob` (frontend) | `/api/v1/job-board/<slug>` answers 404 (the job is gone) | a 307 redirect to `/jobs?closed=1`, which says the job has closed | — |
| `loadAiSettings` → tool loaders | `/api/v1/ai-settings` failed | tools treated as **unlocked** (`ai === null \|\| …`); the API still refuses with `ai-not-connected` | `[server-fetch]` |
| `ReferralClaim` (frontend) | the claim request | ignored: `useClaimReferral().mutate()` just settles with the error; the cookie stays, so the next visit retries | — |
| `pool.on("error")` | an idle pg client dies | logged; the pool discards the client | `[db] idle client error` |
| `resolveSslConfig` (development) | no CA certificate | unverified TLS, with a warning (in production it throws) | `[db] No SUPABASE_DB_CA_CERT …` |

---

## H5. Logging

There is no logging library or request id. Everything goes to `console.error` / `console.warn` with a bracketed prefix, so the host's log stream is the only full record. Unexpected errors are also reported to Sentry when `NEXT_PUBLIC_SENTRY_DSN` is set: route handlers and MCP tools through `reportError`, server rendering through `onRequestError`, the browser through the error pages and the SDK ([error tracking](../operations/error-tracking.md)). Console output is not sent there. Production error pages show Next's `digest`, which matches the server log line.

| Prefix | Source |
|---|---|
| `[api] <label> failed` | `with-error-handler.ts`: every unexpected route error, with the route's `label` (e.g. `preferences.update`) |
| `[server-fetch]` | `server-fetch.ts`: backend unreachable, non-2xx other than 404, non-JSON (from the frontend's server). A 404 is an answer, not a fault, so it isn't logged |
| `[db]` | pool idle errors, rollback failures, missing CA certificate |
| `[rate-limit]` | store failures, sweep failures, ignored env overrides |
| `[ai]` | undecryptable keys, a provider refusing a request (with its body, never the key), retired models, models no longer on the list |
| `[cover-letter]`, `[cv-review]`, `[cv-tailor]`, `[hr-email]`, `[ai-tools]` | AI tool retries and fallbacks |
| `[skills]` | GitHub read failures, invalid `SKILLS_*` env values, manifest/file mismatches |
| `[auth]`, `[auth/clerk-webhook]` | auth-disabled warning, webhook signature failures |
| `[setup]`, `[referrals]` | soft failures listed in H4 |
| `[app]`, `[dashboard]` | error boundaries (in the browser console) |
