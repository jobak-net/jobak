# Application lifecycle

How Jobak starts, what runs in front of every request, how the page tree and its providers are built, and how the backend's modules are assembled on first use.

**Related:** [Request lifecycle](request-lifecycle.md) · [Authentication](authentication-flow.md) · [File dependency graph](dependency-graph.md) · [Back to overview](../README.md)

Colour legend used in every diagram: 🟦 frontend / UI · 🟪 business logic · 🟩 database · 🟧 external service · 🟥 error · ⬜ infrastructure / configuration.

---

## A1. Process start and the per-request entry point

**What it shows:** what happens between `next start` and a route running. **Starts:** the Node process. **Ends:** a page or an API route handler.

There is no custom server and no `instrumentation.ts`. Nothing initialises eagerly at boot: the database pool, the auth module and every backend module are created lazily on the first request that needs them (see [A3](#a3-backend-modules-assembled-on-first-use)). The only code that runs on *every* request is the proxy, `src/proxy.ts` (the Next 16 name for middleware).

<!-- diagram: lifecycle-request-entry -->
```mermaid
flowchart TD
    start(["next start / next dev<br/><i>package.json scripts</i>"]):::infra
    cfg["next.config.ts<br/><i>only headers(): /flags/* cached 1 year</i>"]:::infra
    req(["Incoming HTTP request"]):::fe
    matcher{"proxy matcher<br/><i>src/proxy.ts config.matcher</i><br/>static files and _next excluded"}:::infra
    proxy["proxy = withAuthSession(runSteps([...]))<br/><i>src/proxy.ts</i>"]:::infra
    mode{"isAuthEnabled()<br/><i>src/shared/auth/auth-mode.ts</i>"}:::infra
    clerk["clerkMiddleware() built lazily on first request<br/><i>src/backend/shared/proxy/auth-session.ts</i>"]:::ext
    bare["handler runs without Clerk"]:::infra
    steps["runSteps()<br/><i>src/backend/shared/proxy/pipeline.ts</i>"]:::infra
    retired{"redirectRetired<br/><i>.../proxy/retired-paths.ts</i>"}:::infra
    redirect(["307 redirect<br/>/settings → /dashboard/settings<br/>/forgot-password etc → /login"]):::infra
    referral["captureReferral<br/><i>.../proxy/referral-capture.ts</i><br/>sets jobak_ref cookie on /register?ref=…"]:::infra
    next(["NextResponse.next() — continue to the route"]):::infra
    page["Page / layout render<br/><i>src/app/**/page.tsx</i>"]:::fe
    api["API route handler<br/><i>src/app/api/v1/**/route.ts</i>"]:::infra
    static(["Served directly by Next<br/>(no proxy)"]):::infra

    start --> cfg --> req --> matcher
    matcher -- "static asset" --> static
    matcher -- "page or /api/*" --> proxy --> mode
    mode -- "true (default, unset)" --> clerk --> steps
    mode -- "false" --> bare --> steps
    mode -. "typo → throws" .-> err(["Error: AUTH_ENABLED must be true or false"]):::err
    steps --> retired
    retired -- "matches a retired path" --> redirect
    retired -- "no match" --> referral --> next
    next --> page
    next --> api

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

**Notes**

- The matcher deliberately includes `/api(.*)`: `auth()` inside a route handler only works if `clerkMiddleware()` has seen the request (comment in `src/proxy.ts`).
- The Clerk middleware is **bare**: it reads the session and protects nothing. Protection happens later, in `withMiddlewares({ auth: "required" })` on API routes and in the server-side guards of pages ([authentication](authentication-flow.md)).
- `AUTH_ENABLED` is read on every request, not cached, so the proxy, the root layout and the backend composition root always agree, even when `next dev` reloads `.env` mid-process.
- Steps that end the request (redirects) run before steps that only add to it, as `src/proxy.ts` documents.

---

## A2. Root layout, providers and route groups

**What it shows:** the React tree every page renders inside. **Starts:** `RootLayout`. **Ends:** the four route-group layouts.

<!-- diagram: lifecycle-provider-tree -->
```mermaid
flowchart TD
    root["RootLayout (server)<br/><i>src/app/layout.tsx</i><br/>metadata, viewport, Geist fonts, globals.css"]:::fe
    auth{"isAuthEnabled()<br/><i>src/shared/auth</i>"}:::infra
    clerkP["ClerkProvider<br/><i>@clerk/nextjs</i><br/>publishableKey, signIn/signUp URLs,<br/>fallback redirects: /dashboard, /onboarding"]:::ext
    rootP["RootProvider (client)<br/><i>src/frontend/shared/providers/root-provider.tsx</i>"]:::fe
    modeP["AuthModeProvider<br/><i>.../providers/auth-mode-provider.tsx</i><br/>useAuthEnabled() for client code"]:::fe
    queryP["QueryProvider<br/><i>.../providers/query-provider.tsx</i><br/>one QueryClient per tab, defaults from<br/><i>src/frontend/shared/api/query-config.ts</i>"]:::fe

    pub["(public)/layout.tsx<br/>Navigation + FooterSection<br/><i>src/frontend/modules/marketing</i>"]:::fe
    authL["(auth)/layout.tsx<br/>redirect('/dashboard') when auth is off,<br/>else AuthShell"]:::fe
    onb["(onboarding)/layout.tsx<br/>metadata only (noindex)"]:::fe
    prot["(protected)/layout.tsx<br/>await resolveDashboardAccess()"]:::fe
    guard{"access.kind"}:::logic
    shell["DashboardShell<br/><i>src/frontend/modules/dashboard/components/shell</i><br/>Sidebar · Topbar · ReferralClaim"]:::fe
    failed["LoadFailed<br/><i>src/frontend/shared/components/load-failed.tsx</i>"]:::err
    redir(["redirect /login or /onboarding<br/>(thrown inside the guard)"]):::infra

    root --> auth
    auth -- "true" --> clerkP --> rootP
    auth -- "false: no ClerkProvider at all" --> rootP
    rootP --> modeP --> queryP
    queryP --> pub
    queryP --> authL
    queryP --> onb
    queryP --> prot --> guard
    guard -- "ready" --> shell
    guard -- "load-failed" --> failed
    guard -- "unauthorized / not onboarded" --> redir

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

**Notes**

- **Global client state** is limited to two contexts: `AuthModeProvider` (one boolean) and TanStack Query's cache. There is no Redux, Zustand or app-wide React context. Everything else is component state in `use-<name>.ts` hooks or browser `localStorage` (onboarding drafts, the Apify token, LiveKit settings).
- With auth disabled, the tree has **no** `ClerkProvider`. Client code must check `useAuthEnabled()` before touching a Clerk hook, for example `Topbar` before rendering `<UserButton />`.
- Static marketing pages are prerendered at build time, so whether `ClerkProvider` wraps them is decided by the build-time `AUTH_ENABLED` (comment in `src/shared/auth/auth-mode.ts`).
- `resolveDashboardAccess` is wrapped in React `cache()`, so the layout and the page's `requireDashboardUser()` share **one** `/api/v1/me` call per request.

### Route groups and what each page loads

| URL | Page file | Server loaders (each one `serverFetch`es the API) | View |
|---|---|---|---|
| `/` and the marketing pages (about, faq, features, how-it-works, privacy, terms, support) | `src/app/(public)/**/page.tsx` | none: static | `marketing` views |
| `/jobs`, `/jobs/[slug]` | `src/app/(public)/jobs/…` | `loadJobBoard`, `loadJobBoardJob` | `JobBoardView`, `JobDetailView` |
| `/talent` | `src/app/(public)/talent/page.tsx` | `loadTalent` | `TalentView` |
| `/feedback` | `src/app/(public)/feedback/page.tsx` | none (posts from the browser) | `FeedbackView` |
| `/login`, `/register` | `src/app/(auth)/…/[[...rest]]/page.tsx` | none: Clerk's `<SignIn>` / `<SignUp>` | Clerk components |
| `/onboarding` | `src/app/(onboarding)/onboarding/page.tsx` | `resolveOnboardingAccess("questions")`, `loadOnboardingQuestions` | `OnboardingFlow` |
| `/onboarding/ai` | `src/app/(onboarding)/onboarding/ai/page.tsx` | `resolveOnboardingAccess("ai-setup")`, `loadAiSetup` | `AiSetupFlow` |
| `/dashboard` | `src/app/(protected)/dashboard/page.tsx` | `requireDashboardUser`, `loadJobs`, `loadAiSettings`, `loadApplicant`, `loadApplications` | `OverviewView` |
| `/dashboard/matches`, `/dashboard/saved` | `…/matches`, `…/saved` | `loadJobs` | `MatchesView`, `SavedJobsView` |
| `/dashboard/preferences` | `…/preferences` | `loadPreferencesForm` | `PreferencesView` |
| `/dashboard/settings` | `…/settings` | `requireDashboardUser`, `loadAiSettings` | `SettingsView` |
| `/dashboard/referrals` | `…/referrals` | `loadReferralInvite` | `ReferralsView` |
| `/dashboard/cover-letter`, `cv-review`, `cv-tailor`, `hr-email` | `…/<tool>/page.tsx` | `load<Tool>Page` (user, AI settings, skill manifest, applicant) | `AiToolGate` + `<Tool>View` |
| `/dashboard/interview-prep` | `…/interview-prep` | `loadInterviewPrepPage` | `InterviewPrepView` (LiveKit, browser only) |
| `/dashboard/job-collection` | `…/job-collection` | `loadJobCollectionPage` | `JobCollectionView` (Apify, browser only) |
| `/dashboard/applications` | `…/applications` | `loadApplications` (a promise, read with `use()`) | `ApplicationsView` |

---

## A3. Backend modules assembled on first use

**What it shows:** how a route gets its use cases. **Starts:** the first `getXModule()` call in a process. **Ends:** a cached module object.

Every backend module has a **composition root** (`src/backend/modules/<name>/composition.ts`). It builds the repositories, wires them into use-case classes, and caches the result on `globalThis` (so dev hot reloads don't leak objects). Most roots carry a `VERSION` constant: bump it when the module's shape changes, or a running dev server keeps serving the old object.

<!-- diagram: lifecycle-composition-roots -->
```mermaid
flowchart LR
    route["route handler<br/><i>src/app/api/v1/**/route.ts</i>"]:::infra
    get{"getXModule()<br/>globalThis cache valid?<br/>(same VERSION, and for auth the same AUTH_ENABLED)"}:::logic
    cached(["return cached module"]):::logic
    build["build(): new PgXRepository()<br/>+ new XUseCase(repository, …ports)"]:::logic
    store["globalThis.xModule = { version, module }"]:::infra
    route --> get
    get -- "yes" --> cached
    get -- "no" --> build --> store --> cached

    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

Composition roots that depend on other modules call them **through their `get…Module()` function on each call**, never a captured copy, so a rebuilt auth module (after `AUTH_ENABLED` changes) is always the one in use:

<!-- diagram: lifecycle-module-wiring -->
```mermaid
flowchart LR
    account["account<br/><i>account/composition.ts</i>"]:::logic
    auth["auth<br/><i>auth/composition.ts</i><br/>Clerk or Local identity"]:::logic
    prefs["preferences<br/><i>preferences/composition.ts</i>"]:::logic
    cat["job-catalogue<br/><i>job-catalogue/composition.ts</i>"]:::logic
    search["job-search<br/><i>job-search/composition.ts</i>"]:::logic
    tools["ai-tools<br/><i>ai-tools/composition.ts</i>"]:::logic
    integ["integrations<br/><i>integrations/composition.ts</i><br/>AI provider factory"]:::logic
    other["applicant · feedback · job-board ·<br/>referrals · talent<br/>(no module dependencies)"]:::logic

    account -- "AccountSources.currentUser" --> auth
    account -- "hasCompletedOnboarding" --> prefs
    search -- "PreferencesReader port" --> prefs
    prefs -- "TitleCatalogue port" --> cat
    tools -- "PreferencesProfileReader" --> prefs
    tools -- "aiFor = clientForUser" --> integ

    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
```

| Composition root | Cache key | Builds |
|---|---|---|
| `auth/composition.ts` | `authEnabled` + `VERSION = 2` | `PgUserRepository`, `ClerkIdentityProvider` or `LocalIdentityProvider`, `ClerkIdentityWebhook` → `GetCurrentUserUseCase`, `SyncUserUseCase` |
| `account/composition.ts` | none (built once) | `GetAccountStatusUseCase(sources)` |
| `preferences/composition.ts` | `VERSION = 2` | `PgPreferencesRepository` → get, onboardingStatus, completeOnboarding, update |
| `job-catalogue/composition.ts` | none (built once) | `PgJobCatalogueRepository` → listFields (5-minute in-memory cache), search, resolve |
| `job-search/composition.ts` | `VERSION = 4` | `PgSearchStatsRepository`, `PgJobPoolRepository`, `PgBookmarkRepository` |
| `integrations/composition.ts` | `VERSION = 3` | `PgAiSettingsRepository` + `createAiClient` + `encryptSecret` / `decryptSecret` → 6 AI-settings use cases |
| `ai-tools/composition.ts` | `VERSION = 7` | `GitHubSkillRepository`, `PreferencesProfileReader` → 6 tool use cases + 2 skill use cases |
| `applicant`, `feedback`, `job-board`, `referrals`, `talent` | `VERSION = 1` or `2` | one `Pg…Repository` each |

Two process-wide singletons sit beside the modules, also cached on `globalThis`: the **pg `Pool`** (`src/backend/shared/database/connection.ts`, keyed by `SUPABASE_DB_URL`) and the **`RateLimiter`** (`src/backend/shared/rate-limit/index.ts`).

---

## A4. Configuration: where each environment variable is read

All configuration is environment variables, read **when first needed**. Nothing is validated at boot, so a missing variable fails the first request that needs it, with a message that names it.

| Variable | Read in | Effect when missing / invalid |
|---|---|---|
| `AUTH_ENABLED` | `src/shared/auth/auth-mode.ts` (proxy, root and auth layouts, auth composition, 4 routes) | unset = **enabled**; a typo throws |
| `CLERK_PUBLISHABLE_KEY` / `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `src/shared/auth/auth-mode.ts`, `auth/infrastructure/config/auth-config.ts` | throws when auth is on |
| `CLERK_SECRET_KEY` | `auth-config.ts` (checked); read by Clerk's SDK itself | throws when auth is on |
| `CLERK_WEBHOOK_SIGNING_SECRET` | `verifyWebhook` (Clerk SDK) in `clerk.identity-webhook.ts` | webhook → 400 |
| `SUPABASE_DB_URL` | `src/backend/shared/database/connection.ts` | throws; not a `postgres://` URL also throws |
| `SUPABASE_DB_CA_CERT` / `SUPABASE_DB_CA_CERT_PEM` | `src/backend/shared/database/ssl.ts` | production: throws; dev: unverified TLS + warning |
| `ENCRYPTION_SECRET` | `src/backend/shared/crypto/secret-box.ts` | throws (must be 64 hex characters) |
| `MCP_RESOURCE_URL` | `src/shared/mcp/mcp-auth.ts` (the MCP endpoint and its OAuth metadata) | auth on: every `/api/mcp` request throws, naming it; local mode: not needed |
| `API_BASE_URL` | `src/frontend/shared/api/server-fetch.ts` | defaults to the request's own origin |
| `NEXT_PUBLIC_API_BASE_URL` | `src/frontend/shared/api/client-fetch.ts` | defaults to same origin |
| `RATE_LIMIT_<NAME>` | `src/backend/shared/rate-limit/config.ts` | default policy; `off` disables; an unparseable value is ignored with a warning |
| `AI_MODEL_<PROVIDER>`, `AI_TIMEOUT_MS` | `src/backend/modules/integrations/ai/config.ts` | shared default model; 90 s timeout |
| `SKILLS_REPO`, `SKILLS_REF`, `SKILLS_GITHUB_TOKEN` | `ai-tools/skills/infrastructure/github-skill.repository.ts` | `jobak-net/career-agent-skills@main` |
| `NEXT_PUBLIC_APP_ENV` | `src/frontend/shared/config/site.ts` | anything but production → pages are kept out of search indexes |

---

## A5. A user's journey through the app (state)

**What it shows:** the account states the guards check, and what moves a user between them. **Starts:** an anonymous visitor. **Ends:** a fully set-up account.

<!-- diagram: lifecycle-user-states -->
```mermaid
stateDiagram-v2
    [*] --> Visitor
    Visitor --> ClerkAccount: signs up on /register (Clerk)
    state "Clerk account, no users row yet" as ClerkAccount
    ClerkAccount --> Provisioned: first API call → GetCurrentUserUseCase upserts users
    ClerkAccount --> Provisioned: user.created webhook → SyncUserUseCase
    state "users row, not onboarded" as Provisioned
    Provisioned --> Onboarded: POST /api/v1/onboarding (onboarding_completed = true)
    state "Onboarded, no AI key" as Onboarded
    Onboarded --> Ready: PUT /api/v1/ai-settings/key (verified + encrypted)
    state "Ready: AI tools unlocked" as Ready
    Ready --> Onboarded: DELETE last key
    Provisioned --> [*]: user.deleted webhook (cascade)
    Onboarded --> [*]: user.deleted webhook
    Ready --> [*]: user.deleted webhook

    note right of Provisioned
        /dashboard redirects to /onboarding
        (resolveDashboardAccess)
    end note
    note right of Onboarded
        /onboarding redirects to /onboarding/ai.
        AI tool pages show AiToolGate locked.
    end note
```

With `AUTH_ENABLED=false` the first two states collapse: every request is the fixed `local:owner` identity, provisioned on its first request.
