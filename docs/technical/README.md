# Jobak: technical documentation

A map of the Jobak codebase, built by reading the source and tracing real execution paths. Every relationship in these documents comes from the code (`src/`, `db/supabase/`, `eslint.config.mjs`, `package.json`). Inferences are labelled.

**Start here:** read [the system at a glance](#1-the-system-at-a-glance). Then open **[the portal](../index.html)** to see every diagram and add your own notes, or follow a feature through the [feature index](#4-feature-index).

---

## 1. The system at a glance

Jobak is a **Next.js 16 modular monolith**. One deployable app contains three things:

- **a frontend** made of vertical feature slices (`src/frontend/modules/*`), rendered by the App Router (`src/app/`);
- **a backend** made of hexagonal modules (`src/backend/modules/*`), reached only through the JSON API at `src/app/api/v1/*`;
- **shared contracts** (`src/shared/`): the types, error codes and constants both sides agree on.

The frontend **never imports the backend**. Even a server-rendered page fetches its data from the app's own API over HTTP (`serverFetch`). ESLint enforces this, and the extracted graph confirms it: 0 frontend→backend imports out of 2,445 edges.

<!-- diagram: readme-system-context -->
```mermaid
flowchart LR
    user(["Job seeker's browser"]):::fe
    subgraph app["Jobak: one Next.js 16 app"]
        proxy["proxy<br/>src/proxy.ts"]:::infra
        pages["Pages and layouts<br/>src/app/(group)/**/page.tsx"]:::fe
        fe["Frontend modules<br/>src/frontend/modules/*"]:::fe
        api["API routes<br/>src/app/api/v1/**/route.ts"]:::infra
        be["Backend modules<br/>src/backend/modules/*"]:::logic
        shared["Shared contracts<br/>src/shared/*"]:::infra
    end
    pg[("Postgres (Supabase)<br/>db/supabase/*.sql")]:::db
    clerk["Clerk<br/>auth and webhooks"]:::ext
    ai["AI providers<br/>Anthropic, OpenAI, Gemini, Groq"]:::ext
    gh["GitHub<br/>jobak-net/career-agent-skills"]:::ext
    apify["Apify API<br/>(browser only)"]:::ext
    lk["LiveKit<br/>(browser only)"]:::ext
    steel["Steel<br/>(browser only)"]:::ext
    ext["External job writers<br/>(n8n / scrapers, not in repo)"]:::ext

    user --> proxy --> pages --> fe
    fe -- "serverFetch / clientFetch (HTTP)" --> api
    api --> be --> pg
    be --> clerk
    be --> ai
    be --> gh
    clerk -- "POST /api/v1/webhooks/clerk" --> api
    user -- "user's own token" --> apify
    user -- "livekit-client SDK" --> lk
    user -- "user's own Steel key" --> steel
    ext -. "writes jobs and scores (inferred)" .-> pg
    fe -.- shared
    be -.- shared

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

**Starts:** a browser request. **Ends:** Postgres or an outside service. **Notes:**
- Solid arrows are confirmed in the code. The dotted arrow from the external job writers is **inferred**: no code in `src/` inserts into `jobs` or writes match scores, so something outside the repo does (see [data-flow E2](system/data-flow.md#e2-job-data-written-outside-the-app-read-by-it)).
- Apify, LiveKit and Steel are called from the browser with the user's own credentials, which are kept in `localStorage`. Jobak's server never sees them. The company pages Steel reads are the exception: the user can send them along with an AI tool request ([data-flow E5](system/data-flow.md#e5-browser-only-data-apify-livekit-and-steel)).
- The AI provider list is `AI_PROVIDER_IDS` in `src/shared/ai`. Each provider's client is loaded with a **dynamic `import()`** in the factory's registry ([function-call-chains C3](backend/call-chains.md#c3-an-ai-tool-run-cover-letter)).

### The layers

<!-- diagram: readme-layers -->
```mermaid
graph TD
    subgraph L1["Edge"]
        proxy["src/proxy.ts<br/>Clerk session, retired-path redirects, referral cookie"]:::infra
    end
    subgraph L2["Routing: src/app"]
        page["page.tsx = metadata + guard, then loader, then view"]:::fe
        route["route.ts = withMiddlewares(options, handler)"]:::infra
    end
    subgraph L3["Frontend slices: src/frontend/modules/name"]
        guard["api/*.guard.ts, *.loader.ts<br/>(server.ts entry)"]:::fe
        view["views/, components/, hooks/<br/>(index.ts entry)"]:::fe
        apiq["api/*.api.ts, *.queries.ts, *.mutations.ts"]:::fe
    end
    subgraph L4["Backend modules: src/backend/modules/name"]
        comp["composition.ts<br/>getXModule(), cached on globalThis"]:::logic
        uc["application/*.use-case.ts"]:::logic
        port["domain/ (types, ports)"]:::logic
        repo["infrastructure/Pg*Repository"]:::db
    end
    subgraph L5["Platform"]
        mw["backend/shared/http/middlewares"]:::infra
        dbx["backend/shared/database<br/>query, queryOne, transaction"]:::db
        exc["backend/shared/exceptions"]:::err
    end
    shared["src/shared: contracts, error codes, routes, ai"]:::infra

    proxy --> page
    page --> guard --> apiq
    page --> view --> apiq
    apiq -- "HTTP /api/v1" --> route
    route --> mw
    route --> comp --> uc --> port
    repo -. "implements" .-> port
    comp --> repo --> dbx
    uc -. "throws" .-> exc
    mw -. "maps" .-> exc
    view -.- shared
    uc -.- shared

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

**Starts:** the proxy. **Ends:** the database helper. **Notes:** file counts per tier and the edges between them are in [file-dependency-graph D1](system/dependency-graph.md#d1-the-layers-and-the-edges-between-them). The arrows show the intended direction. One inversion exists: `backend/shared` imports the `auth` module (6 edges) to resolve the current user inside `withAuthentication`.

### Legend (all diagrams)

| Colour | Meaning |
|---|---|
| 🟦 Blue | Frontend: pages, views, components, hooks, frontend API functions |
| 🟪 Purple | Business logic: use cases, domain, composition roots |
| 🟩 Green | Database: repositories, SQL, tables |
| 🟧 Orange | External services: Clerk, AI providers, GitHub, Apify, LiveKit, Steel |
| 🟥 Red | Errors: exceptions, error boundaries, failure paths |
| ⬜ Gray | Infrastructure and configuration: proxy, routes, middlewares, shared contracts |

Solid arrows are confirmed in the code. Dotted arrows are either "implements / maps / uses types" or, where marked, **inferred**.

---

## 2. The technical documents

The technical docs are split by side. `system/` covers what spans both sides.

| Folder | Read it to learn… |
|---|---|
| **[system/](system/)** | how the whole app runs: [application lifecycle](system/application-lifecycle.md) (process start, providers, route groups, env vars, user states) · [request lifecycle](system/request-lifecycle.md) (one API call, a server-rendered page, a mutation, a query, **every endpoint**) · [authentication flow](system/authentication-flow.md) · [data flow](system/data-flow.md) · [error handling](system/error-handling.md) · [dependency graph](system/dependency-graph.md) (layers, modules, packages, **dead code**) |
| **[backend/](backend/)** | [architecture](backend/architecture.md) (module anatomy, composition roots, middleware) · [API routes](backend/api.md) · [auth](backend/auth.md) · [proxy](backend/proxy.md) · [rate limiting](backend/rate-limit.md) · [AI providers](backend/ai-providers.md) · [call chains](backend/call-chains.md) · [database](backend/database.md) |
| **[frontend/](frontend/)** | [architecture](frontend/architecture.md) (vertical slices, entries, guards) · [data fetching](frontend/data-fetching.md) · [design system](frontend/design-system.md) · [onboarding steps](frontend/onboarding.md) |
| **[features/](features/)** | one engineering guide per product feature, both sides together: [cover letter](features/cover-letter.md) · [CV review](features/cv-review.md) · [CV tailor](features/cv-tailor.md) · [HR email](features/hr-email.md) · [company research](features/company-research.md) · [interview practice](features/interview-practice.md) · [job collection](features/job-collection.md) · [applications tracker](features/applications-tracker.md) · [MCP server](features/mcp-server.md) |
| **[operations/](operations/)** | [quickstart](operations/quickstart.md) · [scripts](operations/scripts.md) · [testing](operations/testing.md) · [database migrations](operations/database-migrations.md) · [self-hosting](operations/self-hosting.md) · [error tracking](operations/error-tracking.md) · [member contributions](operations/member-contributions.md) · [pre-production checklist](operations/pre-production.md) · [repository rules](operations/repository-rules.md) |
| **[design-records/](design-records/)** | dated design specs and implementation plans, kept as written: `specs/`, `plans/` |
| **[archive/](archive/)** | [the original project overview](archive/project-overview-legacy.md), **out of date**: it describes Supabase Auth, server actions and Grok, which the code no longer uses. Kept for the history of the n8n pipeline it describes |

The product side, in plain language, is in [../business/](../business/README.md). Every diagram here is in **[the portal](../index.html)**.

---

## 3. Codebase in numbers (from the extractor)

| | |
|---|---|
| TypeScript files under `src/` (snapshot, 2026-12-15) | **756**, tests included: frontend 475 (with `src/app`), backend 231 (with `src/app/api`), shared 49, proxy 1 |
| Import edges between them | **2,445** (static, type-only, re-export and dynamic) |
| Tests | **36** `*.test.ts` files, beside the code they test (since 2026-12-21 in `tests/`, with integration, architecture and e2e levels: [testing](operations/testing.md)) |
| External packages imported | **23** |
| Pages | **29** (`page.tsx`) |
| API handlers | **33** in 31 route files under `/api/v1`, plus a catch-all 404 |
| Backend modules | 12: account, ai-tools, applicant, auth, feedback, integrations, job-board, job-catalogue, job-search, preferences, referrals, talent, plus `backend/shared` |
| Frontend modules | 14: ai-tools, applications, auth, dashboard, feedback, job-board, job-collection, job-search, marketing, onboarding, preferences, referrals, settings, talent, plus `frontend/shared` |
| Circular dependencies (runtime imports) | **0** (Tarjan SCC over non-type edges) |
| Frontend → backend imports | **0** |
| Files no entry point reaches | **1** (`src/backend/modules/auth/domain/ports/index.ts`) |
| SQL migrations | `db/supabase/001`–`025` |

In the diagrams, the backend groups `api`, `jobs` and `public` are App Router route groups under `src/app/api/v1/`, not modules in `src/backend/modules/`. The same goes for the frontend `protected`, `public` and `root` groups under `src/app/`.

---

## 4. Feature index

Each row follows a feature from the page a user opens to the table it touches, and links to the flows that describe it.

| Feature | Page(s) | Frontend module | Endpoint(s) | Backend module → repository | Tables | Flows |
|---|---|---|---|---|---|---|
| **Sign up / sign in** | `/register`, `/login` (Clerk `<SignUp>`/`<SignIn>`) | `auth` (`AuthShell` around Clerk's forms, `AuthControls` in the nav) | `GET /me`; `POST /webhooks/clerk` | `account`; `auth` → `PgUserRepository` | `users` | [auth F2–F4](system/authentication-flow.md#f2-registration), [chain C2](backend/call-chains.md#c2-getcurrentuser-who-is-asking-with-just-in-time-provisioning) |
| **Onboarding** | `/onboarding`, `/onboarding/ai` | `onboarding` | `POST /onboarding`, `GET /onboarding/setup-steps/[step]`, `GET /job-fields`, `GET /job-titles`, `PUT /ai-settings/key` | `preferences`, `job-search`, `job-catalogue`, `integrations` | `user_preferences`, `job_fields`, `job_titles` | [chain C5](backend/call-chains.md#c5-finishing-onboarding--saving-preferences), [request R4](system/request-lifecycle.md#r4-a-client-query-job-title-type-ahead), [lifecycle A5](system/application-lifecycle.md#a5-a-users-journey-through-the-app-state) |
| **Dashboard home** | `/dashboard` | `dashboard` (+ loaders from `ai-tools`, `job-search`, `settings`) | `GET /me`, `GET /jobs`, `GET /ai-settings`, `GET /applicant` | `account`, `job-search`, `integrations`, `applicant` | `users`, `jobs`, `user_job_matches`, `user_preferences`, `user_cvs` | [request R2](system/request-lifecycle.md#r2-a-server-rendered-dashboard-page) |
| **Job matches / saved** | `/dashboard/matches`, `/dashboard/saved` | `job-search` | `GET /jobs`, `PUT /jobs/[jobId]/bookmark` | `job-search` → `PgJobPoolRepository`, `PgBookmarkRepository`, `PgSearchStatsRepository` | `jobs`, `sources`, `regions`, `user_job_matches` | [chain C6](backend/call-chains.md#c6-the-users-job-list), [data E2](system/data-flow.md#e2-job-data-written-outside-the-app-read-by-it) |
| **Job preferences** | `/dashboard/preferences` | `preferences` | `GET`/`PUT /preferences` | `preferences` → `PgPreferencesRepository` | `user_preferences` | [data E1](system/data-flow.md#e1-job-preferences), [request R1](system/request-lifecycle.md#r1-an-api-request-through-withmiddlewares) |
| **AI keys and model** | `/dashboard/settings`, `/onboarding/ai` | `settings`, `onboarding` | `GET`/`PUT /ai-settings`, `PUT /ai-settings/key`, `DELETE /ai-settings/key/[provider]`, `PUT /ai-settings/preferred` | `integrations` (ai) → `PgAiSettingsRepository` | `user_preferences` (encrypted JSONB) | [chain C4](backend/call-chains.md#c4-connecting-an-ai-key), [data E3](system/data-flow.md#e3-ai-provider-keys) |
| **AI tools** (cover letter, CV review, CV tailor, HR email) | `/dashboard/cover-letter`, `/cv-review`, `/cv-tailor`, `/hr-email` | `ai-tools` | `POST /ai-tools/*`, `GET /ai-tools/skills/…`, `GET /applicant`, `POST /applicant/cvs` | `ai-tools` → `integrations.ai.clientForUser`, skills repo (GitHub); `applicant` → `PgApplicantRepository` | `user_preferences`, `user_cvs` | [chain C3](backend/call-chains.md#c3-an-ai-tool-run-cover-letter), [chain C8](backend/call-chains.md#c8-skills-read-from-github), [request R3](system/request-lifecycle.md#r3-a-client-mutation-writing-a-cover-letter), [data E4](system/data-flow.md#e4-cvs-and-the-applicants-name) |
| **Company research** | panel inside cover letter, CV tailor, HR email, interview practice; key in `/dashboard/settings?tab=web-research` | `ai-tools/shared` | none of its own (browser → Steel via `lib/steel-client.ts`); pages travel as `company` in `POST /ai-tools/*` | `ai-tools/shared` (`scanCompanyPages`, `fitCompanyToPrompt`) | — (`localStorage` key, `sessionStorage` results) | [data E5](system/data-flow.md#e5-browser-only-data-apify-livekit-and-steel), [feature guide](features/company-research.md) |
| **Interview practice** | `/dashboard/interview-prep` | `ai-tools/interview-prep` | none (browser → LiveKit via `livekit-client`) | — | — (`localStorage`) | [data E5](system/data-flow.md#e5-browser-only-data-apify-livekit-and-steel), [feature guide](features/interview-practice.md) |
| **Job collection** | `/dashboard/job-collection` | `job-collection` | none (browser → Apify via `lib/apify-client.ts`) | — | — (`localStorage`) | [data E5](system/data-flow.md#e5-browser-only-data-apify-livekit-and-steel), [feature guide](features/job-collection.md) |
| **AI assistants (MCP)** | none: an AI assistant calls `/api/mcp` | — | `GET`/`POST`/`DELETE /api/mcp`, `GET /.well-known/oauth-protected-resource/api/mcp` | `mcp` → `job-search`, `preferences`, `applicant`; `auth.resolveUser` | `jobs`, `user_job_matches`, `user_preferences`, `user_cvs` | [feature guide](features/mcp-server.md), [business 19](../business/19-ai-assistants.md) |
| **Applications** | `/dashboard/applications` | `applications` | `GET /applications`, `PUT`/`DELETE /applications/[jobId]` | `applications` → `PgApplicationRepository` | `user_job_matches`, `jobs` | [feature guide](features/applications-tracker.md), [business 15](../business/15-application-tracker.md) |
| **Referrals** | `/dashboard/referrals`; any page with `?ref=` | `referrals` | `GET /referrals`, `POST /referrals/claim` | `referrals` → `PgReferralRepository` | `referrals`, `users` | [data E7](system/data-flow.md#e7-referral-attribution) |
| **Public job board** | `/jobs`, `/jobs/[slug]` | `job-board` | `GET /job-board`, `GET /job-board/[slug]` | `job-board` → `PgJobBoardRepository` | `jobs`, `companies`, `sources`, `regions` | [data E6](system/data-flow.md#e6-public-data-job-board-and-talent) |
| **Talent table** | `/talent` | `talent` | `GET /talent` | `talent` → `PgPublicTalentRepository` | `public_talent` (view) | [data E6](system/data-flow.md#e6-public-data-job-board-and-talent) |
| **Feedback** | `/feedback` | `feedback` | `POST /feedback` | `feedback` → `PgFeedbackRepository` | `feedback` | [errors H1](system/error-handling.md#h1-backend-from-throw-to-response) |
| **Marketing pages** | `/`, `/about`, `/faq`, `/features`, `/how-it-works`, `/privacy`, `/support`, `/terms` | `marketing` | none (static) | — | — | [lifecycle A2](system/application-lifecycle.md#a2-root-layout-providers-and-route-groups) |
| **Rate limiting** (cross-cutting) | — | — | any route with `rateLimit:` | `backend/shared/rate-limit` → `PgRateLimitStore` | `rate_limits` via `consume_rate_limit()` | [chain C7](backend/call-chains.md#c7-rate-limiting) |

All endpoint paths are under `/api/v1`.

---

## 5. How this was verified

| Method | What it establishes |
|---|---|
| **AST extraction** (a one-off pass with the TypeScript compiler API, 2026-12-15) over every `src/**/*.ts(x)` | every import edge, resolved through `@/` and relative paths; whether it is a type-only import, a re-export or a **dynamic `import()`**; every export; every route's HTTP methods and its `withMiddlewares` options (label, auth, rate limit, schemas) |
| **Reading the source** of each entry point, middleware, composition root, use case, repository and frontend loader/guard named in the docs | the call chains and sequence diagrams, which follow function calls, not just imports |
| **Reading the SQL** in `db/supabase/001`–`025` | tables, columns, constraints, triggers, functions, RLS |
| **Cross-checks** | grep-backed checks for every claim in the "dead code", "never thrown" and "unused column" lists |

**Confirmed vs inferred.** A relationship drawn with a solid line, or stated without a qualifier, was seen in the code. Anything that depends on code outside this repository (n8n, scrapers, Clerk internals, Supabase settings) is marked **inferred** or listed under [unverified areas](#7-unverified-areas).

**Dynamic imports:**
- `src/backend/modules/integrations/ai/ai-client.factory.ts` loads each of the 4 provider clients (`infrastructure/providers/{anthropic,openai,gemini,groq}.client.ts`) with `import()` on first use.
- In the browser, the AI tools load heavy packages only when used: `jspdf` (`ai-tools/shared/lib/export-cv.ts`, `export-document.ts`, `interview-prep/lib/evaluation-pdf.ts`), `docx` (`export-cv.ts`, `export-document.ts`), `pdfjs-dist` and `mammoth` (`ai-tools/shared/lib/read-cv-file.ts`).
- That is all 11 dynamic edges in the graph.

These documents describe the code; they don't change it. Where a link in source comments pointed at a doc that moved, only the path in the comment was updated.

---

## 6. Critical observations

These are evidence-based findings, each with the file that shows it. None is a crash bug. They are places where the code differs from its own rules or documentation, or where a cost isn't obvious.

### Rule violations

1. ~~**`referral-claim.tsx` calls `fetch` inside `useEffect`.**~~ Fixed 2026-12-21: the claim goes through `useClaimReferral` (`referrals/api/`, `clientFetch` + TanStack Query) and the `REFERRAL_CLAIM_API_PATH` contract, and the `data-fetching` architecture test ([testing](operations/testing.md)) now fails on any raw `fetch` in frontend code.
2. **The frontend names the AI provider.** The AI tool requests carry `provider`, which the user picks in a dialog (`ai-tools` request contracts). AGENTS.md says "the frontend never names a provider". The server still checks the user holds a key for it (`CreateAiClientForUserUseCase`, 409 otherwise), so this isn't a security gap. Either the code or the rule is out of date.

### Structural

3. **Layering inversion.** `backend/shared` imports the `auth` module (6 edges: `withAuthentication` and its helpers). Shared infrastructure depends on a feature module. ([deps D1](system/dependency-graph.md#d1-the-layers-and-the-edges-between-them))
4. **Module-level mutual dependency** between the frontend modules `settings` and `ai-tools`, each importing the other's public entry. There is no file-level cycle (0 SCCs), but the two can't be understood or moved apart. The `onboarding` module also behaves as a library for others. ([deps D3](system/dependency-graph.md#d3-frontend-modules-and-their-dependencies))
5. **`job-search` imports the `preferences` domain type directly** instead of going through a port or the shared contract. ([deps D2](system/dependency-graph.md#d2-backend-modules-and-their-dependencies))
6. **Composition roots are versioned inconsistently.** Most cache their module on `globalThis` under a `VERSION` key, so editing them in dev rebuilds the module. `account` and `job-catalogue` have no version and keep a stale instance until restart. ([lifecycle A3](system/application-lifecycle.md#a3-backend-modules-assembled-on-first-use))

### Cost and behaviour

7. **Self-HTTP on the server.** Every server-rendered page reaches data through its own API. The dashboard home makes 4 internal requests, and each one runs the proxy, Clerk's session check and a `users` lookup. This is the price of the frontend/backend split. ([request R2](system/request-lifecycle.md#r2-a-server-rendered-dashboard-page))
8. **Silent fallbacks to sample data.** `loadJobs` returns `SAMPLE_JOBS` when the API call fails, with a `PreviewNotice` on the matches view. The AI tool loaders treat a failed AI-settings load as "unlocked". ([errors H4](system/error-handling.md#h4-deliberate-soft-failures-fail-open-or-degrade))
9. **Rate limiting fails open.** If `consume_rate_limit()` errors, the request proceeds. This is deliberate and logged. ([chain C7](backend/call-chains.md#c7-rate-limiting))
10. **Errors are tracked, logs are not collected.** Unexpected errors (server and browser) go to Sentry when `NEXT_PUBLIC_SENTRY_DSN` is set, with the user id only and no request contents. Logs are still `console.*` with `[module]` prefixes, with no logging library or request id. Unknown errors are logged, reported and answered as 503. ([errors H5](system/error-handling.md#h5-logging), [error tracking](operations/error-tracking.md))

### Data

11. **Jobs and match scores are written outside the app.** No code in `src/` inserts into `jobs` or `user_job_matches.score`. The root README and the [legacy project overview](archive/project-overview-legacy.md) mention an n8n trigger, but no such call exists in `src/`. (**Inferred:** an external pipeline writes them.)
12. **Unused columns:** `apify_key_encrypted` and `apify_actors` exist in the schema, but nothing reads or writes them. Apify tokens live only in the browser. ([database G2](backend/database.md#g2-tables-and-relationships))
13. **RLS is probably bypassed.** The app connects with a direct Postgres connection (`pg`), so Supabase row-level security policies most likely don't apply, and row scoping is done in SQL `WHERE user_id = $1`. (**Inferred.** It depends on the connection role, which isn't in the repo.)

### Dead code

14. One unreachable file and a handful of dead exports (`loadAiAccess`, `RunButton`, `useSimulatedRun`, `isAiProvider`, `isCredentialProvider`, `isFeedbackCategory`, `WORLDWIDE`, `ForbiddenError` never thrown, `AuthModule.identity`). Stale "DAL" comments remain in the auth module. Full list: [deps D6](system/dependency-graph.md#d6-dead-code-and-test-only-code).

---

## 7. Unverified areas

The code available here can't confirm these:

- **The job ingestion pipeline** (n8n workflows, scrapers, scoring). It writes `jobs`, `companies` and `user_job_matches`, and lives outside this repository.
- **SQL functions defined but never called from `src/`**, such as `match_candidate_jobs` (two repository comments say they mirror its filters, but no code calls it). They are presumably called by that pipeline. ([database G5](backend/database.md#g5-triggers-generated-columns-and-functions))
- **Clerk's internals:** session refresh, the hosted sign-in steps and webhook retry timing. Only Jobak's side of the contract is documented.
- **Whether RLS applies**, which depends on the database role in `DATABASE_URL`.
- **Runtime-only behaviour:** caching headers set by the hosting platform and the actual latency of the self-HTTP calls.

---

## 8. Regenerating

```bash
node docs/site/tools/build.mjs
```

It bundles every Markdown file under `business/` and `technical/`, and the notes in `.visualizer-history/`, into `site/data/docs.js` for the portal, and fails on a broken relative link or anchor. Run it after changing a doc, then reopen `docs/index.html`.

To add highlights and comments, run the local server instead: `pnpm docs` (`node docs/site/tools/serve.mjs`), then open the address it prints. It builds the bundle fresh on every load.

The portal loads everything through relative `<script>` tags (`site/vendor/`: marked and Mermaid 11, both MIT), so it opens straight from disk. It adds nothing to the app's dependencies.
