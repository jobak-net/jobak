# Function call chains

The most important call chains in Jobak, followed to the bottom rather than stopping at the first import: which function calls which, where it lives, what goes in and out, where errors are thrown or caught, and which steps are asynchronous.

**Related:** [Request lifecycle](../system/request-lifecycle.md) · [Data flow](../system/data-flow.md) · [Error handling](../system/error-handling.md) · [Database flow](database.md) · [Back to overview](../README.md)

How to read the tables: **⏳** means the call is `async` (awaited). **⚠** means the step throws on purpose (an exception from `src/backend/shared/exceptions/`). Every exception ends up in `withErrorHandler` unless a row says it is caught earlier.

| Chain | Entry point | Ends at |
|---|---|---|
| [C1 Middleware composition](#c1-withmiddlewares-builds-the-chain) | `withMiddlewares()` at module load | a `NextRouteHandler` |
| [C2 Who is signed in](#c2-getcurrentuser-who-is-asking-with-just-in-time-provisioning) | `withAuthentication` | `users` row → `PublicUser` |
| [C3 An AI tool run](#c3-an-ai-tool-run-cover-letter) | `POST /api/v1/ai-tools/cover-letter` | provider HTTP API |
| [C4 Connecting an AI key](#c4-connecting-an-ai-key) | `PUT /api/v1/ai-settings/key` | encrypted key in `user_preferences` |
| [C5 Finishing onboarding](#c5-finishing-onboarding--saving-preferences) | `POST /api/v1/onboarding` | `user_preferences` upsert |
| [C6 The user's job list](#c6-the-users-job-list) | `GET /api/v1/jobs` | `Job[]` |
| [C7 Rate limiting](#c7-rate-limiting) | `withRateLimit` / `enforceRateLimit` | `consume_rate_limit()` SQL function |
| [C8 Skills from GitHub](#c8-skills-read-from-github) | `GET /api/v1/ai-tools/skills/[skill]` | `raw.githubusercontent.com` |

---

## C1. `withMiddlewares` builds the chain

**Starts:** a route file's `export const PUT = withMiddlewares(options, handler)`, evaluated once when the module loads. **Ends:** a function Next calls once per request.

<!-- diagram: chain-with-middlewares -->
```mermaid
flowchart TD
    def["withMiddlewares(options, handler)<br/><i>src/backend/shared/http/middlewares/with-middlewares.ts</i>"]:::infra
    list["chain = [withErrorHandler(label), withAuthentication(auth ?? 'none'),<br/>…(rateLimit ? [withRateLimit(policy)] : []), withValidation({ body, query, params })]"]:::infra
    callH["callHandler(ctx) = handler(ctx), then<br/>result instanceof Response ? result : json(result)<br/><i>src/backend/shared/http/respond.ts</i>"]:::infra
    reduce["run = chain.reduceRight((next, mw) => ctx => mw(ctx, next), callHandler)"]:::infra
    perReq["per request: ctx = { request, params: await context.params, user: null, body, query }<br/>return run(ctx)"]:::infra
    def --> list --> reduce
    callH --> reduce
    reduce --> perReq

    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

| Function | File | Arguments | Returns | ⏳ | Errors |
|---|---|---|---|---|---|
| `withMiddlewares` | `shared/http/middlewares/with-middlewares.ts` | `RouteOptions { label, auth?, rateLimit?, body?, query?, params? }`, handler | `NextRouteHandler` | no (returns an async fn) | — |
| `withErrorHandler(label)` | `…/with-error-handler.ts` | ctx, next | `Response` | ⏳ | **catches everything**: `unstable_rethrow`, `BaseError` → status, else logs `[api] <label> failed` → 503 |
| `withAuthentication(mode)` | `…/with-authentication.ts` | ctx, next | `Response` | ⏳ | ⚠ `UnauthorizedError` when `required` and no user. A failed lookup is **thrown** (→ 503), not treated as signed out |
| `withRateLimit(policy)` | `…/with-rate-limit.ts` | ctx, next | `Response` + `RateLimit-*` headers | ⏳ | ⚠ `TooManyRequestsError` (429 + `Retry-After`) |
| `withValidation(schemas)` | `…/with-validation.ts` | ctx, next | `Response` | ⏳ | ⚠ `UnsupportedMediaTypeError` (415), ⚠ `ValidationError` (400, names the field) |

---

## C2. `getCurrentUser`: who is asking, with just-in-time provisioning

**Starts:** `withAuthentication` (or `GET /api/v1/me` via the account module). **Ends:** a `PublicUser`, or `null` when nobody is signed in.

<!-- diagram: chain-current-user -->
```mermaid
sequenceDiagram
    autonumber
    participant MW as withAuthentication
    participant AM as getAuthModule()
    participant UC as GetCurrentUserUseCase.execute
    participant IP as IdentityProvider (Clerk or Local)
    participant UR as PgUserRepository
    participant DB as Postgres users
    participant CK as Clerk Backend API

    MW->>AM: getAuthModule() — rebuilt if AUTH_ENABLED or VERSION changed
    MW->>UC: getCurrentUser.execute()
    UC->>IP: currentExternalId()
    Note right of IP: Clerk: auth() verifies the session token locally (no network).<br/>Local: always "local:owner"
    IP-->>UC: externalId or null
    alt null
        UC-->>MW: null (signed out)
    end
    UC->>UR: findByExternalId(externalId)
    UR->>DB: SELECT … FROM users WHERE external_id = $1
    alt row exists (common path)
        UR-->>UC: User
        UC-->>MW: toPublicUser(user) — externalId dropped
    else first request after sign-up
        UC->>IP: loadIdentity(externalId)
        IP->>CK: clerkClient().users.getUser(id)
        alt Clerk 404 (deleted upstream)
            IP-->>UC: null → treated as signed out
        end
        CK-->>IP: Clerk user → { externalId, email, fullName }
        UC->>UR: upsert(identity)
        UR->>DB: INSERT … ON CONFLICT (external_id) DO UPDATE … RETURNING
        UC-->>MW: toPublicUser(user)
    end
```

| Function | File | In → out | ⏳ | Errors |
|---|---|---|---|---|
| `getAuthModule()` | `backend/modules/auth/composition.ts` | → `AuthModule` | no | throws if Clerk keys are missing (`getClerkKeys`) |
| `GetCurrentUserUseCase.execute()` | `auth/application/use-cases/get-current-user.use-case.ts` | → `PublicUser \| null` | ⏳ | DB or Clerk failures propagate (→ 503) |
| `ClerkIdentityProvider.currentExternalId()` | `auth/infrastructure/providers/clerk.identity-provider.ts` | → `string \| null` | ⏳ | never throws for a missing session |
| `ClerkIdentityProvider.loadIdentity(id)` | same | → `ExternalIdentity \| null` | ⏳ | Clerk 404 → `null`, anything else rethrown |
| `LocalIdentityProvider` | `auth/infrastructure/providers/local.identity-provider.ts` | always `local:owner` | ⏳ | — |
| `PgUserRepository.upsert` | `auth/infrastructure/repositories/user.repository.ts` | `ExternalIdentity` → `User` | ⏳ | `user … vanished during upsert` (Error) |

Concurrent first requests are safe: the upsert is a single `ON CONFLICT (external_id)` statement, so the loser of the race updates the winner's row.

---

## C3. An AI tool run (cover letter)

**Starts:** `POST /api/v1/ai-tools/cover-letter`. **Ends:** a `CoverLetterResponse`. The other tools (`cv-review`, `cv-tailor`, `hr-email`) follow the same spine: `aiFor` → `completeWithRetry` → `BaseAiClient.complete` → `callProvider`. Only the prompts and post-processing differ.

<!-- diagram: chain-ai-tool -->
```mermaid
flowchart TD
    route["POST handler<br/><i>src/app/api/v1/(ai-tools)/ai-tools/cover-letter/route.ts</i><br/>maxDuration = 120 s"]:::infra
    uc["WriteCoverLetterUseCase.execute(user, request)<br/><i>ai-tools/cover-letter/application/write-cover-letter.use-case.ts</i>"]:::logic
    pall{{"Promise.all"}}:::logic
    prof["PreferencesProfileReader.forUser(user)<br/><i>ai-tools/shared/infrastructure/preferences-profile.reader.ts</i><br/>→ getPreferencesModule().get.execute(user.id)"]:::logic
    prefsDb[("user_preferences")]:::db
    aiFor["aiFor(user.id, request.provider)<br/>= integrations.ai.clientForUser.execute<br/><i>integrations/ai/application/ai-settings.use-cases.ts</i>"]:::logic
    find["settings.find(userId) → connected, models<br/>settings.findKey(userId, provider)<br/><i>…/infrastructure/pg-ai-settings.repository.ts</i>"]:::db
    dec["decryptSecret(stored) — the only call site<br/><i>src/backend/shared/crypto/secret-box.ts</i>"]:::infra
    fac["createAiClient({ provider, apiKey, model, rateLimitKey })<br/><i>integrations/ai/ai-client.factory.ts</i><br/>PROVIDERS[provider]() → dynamic import()"]:::logic
    cls["GroqClient / OpenAiClient / AnthropicClient / GeminiClient<br/><i>…/infrastructure/providers/*.client.ts</i>"]:::ext
    scan["scanJobPosting(description) → cleaned, plantedWords, findings<br/><i>src/shared/ai-tools/posting-scan.ts</i><br/>matchSkills, buildCoverLetterPrompt"]:::logic
    retry["completeWithRetry(ai, request, 'cover-letter')<br/><i>ai-tools/shared/application/complete-with-retry.ts</i><br/>one retry when the provider names a wait ≤ 20 s"]:::logic
    complete["BaseAiClient.complete(request)<br/><i>…/infrastructure/base-ai-client.ts</i><br/>enforceRateLimit(provider, userId), defaults, JSON instruction"]:::logic
    send["send() → callProvider({ url, headers, body, timeoutMs })<br/><i>…/infrastructure/http.ts</i>"]:::infra
    prov(["Provider HTTP API<br/>api.groq.com · api.openai.com · api.anthropic.com · generativelanguage.googleapis.com"]):::ext
    read["readCoverLetterReply(text) — null → ServiceUnavailableError"]:::logic
    revise["revise(): reviewSentences → second completeWithRetry → applyRevisions<br/><i>cover-letter/domain/cover-letter-revision.ts</i><br/>any failure keeps the draft"]:::logic
    resp(["CoverLetterResponse { letter, provider, model, matchedSkills,<br/>postingFindings, plantedWordsInLetter, styleFlags }"]):::logic

    route --> uc --> pall
    pall --> prof --> prefsDb
    pall --> aiFor --> find --> dec --> fac --> cls
    uc --> scan --> retry --> complete --> send --> prov
    prov --> read --> revise --> resp

    aiFor -. "no key / undecryptable → AiNotConnectedError 409" .-> e1(["409"]):::err
    send -. "401/403 → AiKeyRejectedError 422<br/>429 → AiProviderLimitedError<br/>5xx, timeout → ServiceUnavailableError 503<br/>model gone → AiModelUnavailableError 422" .-> e2(["4xx / 503"]):::err
    complete -. "over our limit → TooManyRequestsError 429" .-> e3(["429"]):::err

    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

| Step | Function | File | Arguments → returns | ⏳ | Errors |
|---|---|---|---|---|---|
| 1 | `WriteCoverLetterUseCase.execute` | `ai-tools/cover-letter/application/write-cover-letter.use-case.ts` | `(user, CoverLetterRequest)` → `CoverLetterResponse` | ⏳ | ⚠ `ServiceUnavailableError` when the reply is cut off or unusable |
| 2 | `CreateAiClientForUserUseCase.execute` | `integrations/ai/application/ai-settings.use-cases.ts` | `(userId, { provider })` → `AiClient` | ⏳ | ⚠ `AiNotConnectedError` (no key, wrong provider, undecryptable; the last one is logged as `[ai]`) |
| 3 | `decryptSecret` | `shared/crypto/secret-box.ts` | `"iv:ciphertext"` → plaintext | ⏳ | throws on a bad value or a changed `ENCRYPTION_SECRET` (caught in step 2) |
| 4 | `createAiClient` | `integrations/ai/ai-client.factory.ts` | `AiClientOptions` → `AiClient` | ⏳ (dynamic import) | ⚠ `InternalServerError` for an unknown provider or an empty key |
| 5 | `completeWithRetry` | `ai-tools/shared/application/complete-with-retry.ts` | `(ai, request, label)` → `AiCompletion` | ⏳ | catches `AiProviderLimitedError` once when the wait is ≤ 20 s, otherwise rethrows |
| 6 | `BaseAiClient.complete` | `integrations/ai/infrastructure/base-ai-client.ts` | `AiCompletionRequest` → `AiCompletion` | ⏳ | ⚠ `InternalServerError` (no messages), ⚠ `TooManyRequestsError` via `enforceRateLimit` |
| 7 | `callProvider` | `integrations/ai/infrastructure/http.ts` | `ProviderRequest` → provider JSON | ⏳ | maps every failure to an exception; logs the provider's body as `[ai]`, never the key |
| 8 | `revise` (private) | write-cover-letter use case | draft → final letter | ⏳ | **swallows** failures and keeps the draft |

**Dynamic imports:** the factory's registry (`PROVIDERS`) loads one provider module per request with `import()`, so a Groq user's request never loads the Anthropic client. These are the only runtime-resolved imports in the backend (verified by the extractor). The frontend has 7 more (`jspdf`, `docx`, `pdfjs-dist`, `mammoth`, loaded on demand for CV import and export).

---

## C4. Connecting an AI key

**Starts:** `PUT /api/v1/ai-settings/key` from onboarding's AI step or Settings (`connectAiKey` → `useConnectAiKey`). **Ends:** an `AiSettingsResponse`. The key itself never comes back.

<!-- diagram: chain-connect-key -->
```mermaid
sequenceDiagram
    autonumber
    participant RT as PUT /api/v1/ai-settings/key
    participant UC as ConnectAiKeyUseCase
    participant F as createAiClient
    participant C as Provider client (BaseAiClient)
    participant P as Provider API
    participant E as encryptSecret
    participant R as PgAiSettingsRepository
    participant DB as user_preferences

    RT->>RT: withMiddlewares (auth required, rate limit "ai-settings.key" 10/min, zod aiKeySchema)
    RT->>UC: execute(user.id, { provider, key, model? })
    UC->>F: createAiClient({ provider, apiKey: key.trim(), rateLimitKey: userId })
    F-->>UC: client
    UC->>C: verifyKey()
    C->>C: enforceRateLimit(provider, userId)
    C->>P: probe — GET /models (free, authenticated)
    alt key refused (401/403, or Gemini's 400)
        P-->>C: error
        C-->>RT: throw AiKeyRejectedError (422) — nothing stored
    end
    UC->>E: encryptSecret(apiKey) — AES-256-GCM, fresh IV
    E-->>UC: "iv:ciphertext"
    UC->>R: saveKey(userId, provider, encrypted, model)
    R->>DB: UPDATE … ai_keys_encrypted || {provider: …}, ai_providers = provider first, groq legacy column, ai_models
    alt no user_preferences row (onboarding not finished)
        R-->>UC: false → throw NotFoundError
    end
    UC->>R: find(userId)
    UC-->>RT: { connected, preferred, models, defaults }
```

---

## C5. Finishing onboarding / saving preferences

**Starts:** `POST /api/v1/onboarding` (or `PUT /api/v1/preferences`). **Ends:** `SaveResult`: `{ ok: true, preferences }` or `{ ok: false, stepId, message }`. A refusal is a normal 200 answer that names the step to go back to.

<!-- diagram: chain-onboarding -->
```mermaid
flowchart TD
    flow["OnboardingFlow → useOnboarding → useSaveOnboarding<br/><i>frontend/modules/onboarding/questions/orchestrator/</i>"]:::fe
    route["POST /api/v1/onboarding<br/><i>src/app/api/v1/(account)/onboarding/route.ts</i><br/>zod jobPreferenceSchema (shape)"]:::infra
    uc["CompleteOnboardingUseCase.execute(userId, raw)<br/><i>preferences/application/save-preferences.use-cases.ts</i>"]:::logic
    check["checkDraft(raw, titles)"]:::logic
    parse["parsePreferences(raw)<br/><i>preferences/domain/job-preferences.ts</i>"]:::logic
    rules["validateForCompletion(draft)<br/><i>src/shared/onboarding/steps</i><br/>(the same rules the browser runs)"]:::logic
    resolve["titles.resolve(jobTitles) → ResolveTitlesUseCase<br/><i>job-catalogue/application/job-catalogue.use-cases.ts</i>"]:::logic
    catRepo["PgJobCatalogueRepository.resolve<br/>case-insensitive match → canonical titles"]:::db
    save["PgPreferencesRepository.save(userId, draft, { completeOnboarding: true })<br/>INSERT … ON CONFLICT (user_id) DO UPDATE"]:::db
    reval["revalidatePath('/dashboard', 'layout')<br/>(only when ok)"]:::infra
    refused(["{ ok: false, stepId, message }"]):::err
    ok(["{ ok: true, preferences }"]):::logic

    flow --> route --> uc --> check --> parse --> rules
    rules -- "a step's rule fails" --> refused
    rules --> resolve --> catRepo
    catRepo -- "unknown titles" --> refused
    catRepo --> save --> ok --> reval

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

`UpdatePreferencesUseCase` (behind `PUT /api/v1/preferences`) runs the same `checkDraft` and saves with `completeOnboarding: false`, so it never touches the onboarding flag.

---

## C6. The user's job list

**Starts:** `GET /api/v1/jobs` (called by `loadJobs` on the server). **Ends:** at most 100 `Job` objects, best score first.

<!-- diagram: chain-list-jobs -->
```mermaid
flowchart LR
    uc["ListUserJobsUseCase.execute(userId)<br/><i>job-search/application/list-user-jobs.use-case.ts</i>"]:::logic
    prefs["PreferencesReader.get → getPreferencesModule().get<br/>no titles → return []"]:::logic
    pool["PgJobPoolRepository.pool({ workplaces, countries, limit: 400 })<br/>jobs WHERE is_active, workplace (none = onsite) and country filters"]:::db
    matches["PgJobPoolRepository.matches(userId)<br/>user_job_matches: score, scored_at, bookmark, reason"]:::db
    filter["filter: titleMatches(job.title, wanted)<br/><i>job-search/domain/title-match.ts</i><br/>(normalise, fold front end / back end / full stack,<br/>then every word longer than 2 chars starts a word;<br/>engineer = developer, mobile = iOS / Android;<br/>SQL twin job_title_matches, 039)"]:::logic
    map["map to Job: merge score and bookmark,<br/>sanitizeDescription(html)<br/><i>src/backend/shared/html/sanitize-description.ts</i>"]:::logic
    sort["sort by score desc (unscored last), slice(0, 100)"]:::logic
    out(["Job[] — src/shared/contracts/jobs.ts"]):::logic
    uc --> prefs
    uc --> pool
    uc --> matches
    pool --> filter --> map --> sort --> out
    matches --> map

    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
```

`pool` and `matches` run in parallel (`Promise.all`). Scores are **read**, never computed here: the app does not write `user_job_matches.score`. See [data flow E2](../system/data-flow.md#e2-job-data-written-outside-the-app-read-by-it).

---

## C7. Rate limiting

**Starts:** `withRateLimit(policy)` for our routes, or `enforceRateLimit(name, key)` before an outbound call. **Ends:** a decision, or a thrown 429.

<!-- diagram: chain-rate-limit -->
```mermaid
flowchart TD
    mw["withRateLimit(policy)<br/><i>shared/http/middlewares/with-rate-limit.ts</i><br/>subject: global → 'all', user → 'user:id', else 'ip:x-forwarded-for'"]:::infra
    out["enforceRateLimit(name, key)<br/><i>shared/rate-limit/index.ts</i><br/>used by BaseAiClient (per provider + user)<br/>and GitHubSkillRepository ('skills-github', 'global')"]:::infra
    lim["getRateLimiter().enforce(policy, key)<br/><i>shared/rate-limit/rate-limiter.ts</i>"]:::infra
    res["resolvePolicy(name, env)<br/><i>shared/rate-limit/config.ts</i><br/>RATE_LIMIT_NAME override, or 'off'"]:::infra
    store["PgRateLimitStore.consume('policy:key', windowSeconds)<br/><i>shared/rate-limit/pg-rate-limit.store.ts</i>"]:::db
    fn[("SELECT … FROM consume_rate_limit($1, interval)<br/>atomic upsert — db/supabase/015_rate_limits.sql")]:::db
    sweep["every 200th call: store.sweep() → sweep_rate_limits() (fire and forget)"]:::db
    allow(["decision { allowed, limit, remaining, resetAt }"]):::infra
    deny(["TooManyRequestsError 429 + Retry-After"]):::err
    open(["store unreachable → log [rate-limit], allow the call (fail open)"]):::err

    mw --> lim
    out --> lim
    lim --> res
    res -- "off" --> allow
    res --> store --> fn
    store -. "throws" .-> open
    fn --> sweep
    fn --> allow
    allow -- "count over limit" --> deny

    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

The policy names are a typed union (`RateLimitPolicyName`). `BaseAiClient` calls `enforceRateLimit(this.provider, …)`, so every id in `AI_PROVIDER_IDS` must have a policy or the build fails.

---

## C8. Skills read from GitHub

**Starts:** `GET /api/v1/ai-tools/skills/[skill]` (the tool pages' server loaders) or `…/versions/[version]` (`useSkillVersion` in the browser). **Ends:** a manifest, or one version's `SKILL.md`.

| Function | File | Behaviour |
|---|---|---|
| `ListSkillVersionsUseCase.execute(skill)` | `ai-tools/skills/application/skill.use-cases.ts` | manifest → versions sorted newest first; ⚠ `NotFoundError` when there's no manifest |
| `GetSkillVersionUseCase.execute(skill, version)` | same | serves only versions listed in the manifest; ⚠ `NotFoundError` otherwise, logged when the file is missing |
| `GitHubSkillRepository.manifest(name)` ⏳ | `ai-tools/skills/infrastructure/github-skill.repository.ts` | cached 5 minutes; on a failed re-read serves the last good copy for 30 s more; with nothing cached the error goes up (503) |
| `GitHubSkillRepository.content(name, version)` ⏳ | same | cached forever (released versions never change) |
| `fetchText(path)` ⏳ (private) | same | `enforceRateLimit("skills-github", "global")`, then `fetch(raw.githubusercontent.com/<repo>/<ref>/<path>)`, 8 s timeout; 404 → `null`; other failures → ⚠ `ServiceUnavailableError` |
| `once(key, run)` (private) | same | concurrent reads of the same file share one request |
