# Authentication and authorization

Jobak doesn't do identity itself. **Clerk** owns sign-up, sign-in, passwords, OAuth, sessions and sign-out. Jobak maps a Clerk identity to its own `users` row and scopes every query by that row's id. One switch, `AUTH_ENABLED`, turns all of it off for a single-owner, self-hosted copy.

**Related:** [Application lifecycle](application-lifecycle.md) · [Request lifecycle](request-lifecycle.md) · [Function call chains C2](../backend/call-chains.md#c2-getcurrentuser-who-is-asking-with-just-in-time-provisioning) · [Back to overview](../README.md)

| Concern | Where | Section |
|---|---|---|
| Mode switch | `src/shared/auth/auth-mode.ts` | [F1](#f1-the-auth_enabled-switch) |
| Registration | Clerk `<SignUp>` on `/register` + JIT provisioning + webhook | [F2](#f2-registration) |
| Login and session start | Clerk `<SignIn>` on `/login` → `/dashboard` guard | [F3](#f3-login-and-the-first-dashboard-request) |
| Per-request verification | `clerkMiddleware` → `auth()` → `users` lookup | [F4](#f4-every-request-verifying-the-session) |
| Webhook sync | `POST /api/v1/webhooks/clerk` | [F5](#f5-keeping-users-in-step-the-clerk-webhook) |
| Protection and permissions | `withMiddlewares({ auth })`, page guards, row scoping | [F6](#f6-authorization) |
| Logout and expiry | Clerk `<UserButton>`, 401 handling | [F7](#f7-logout-and-session-expiry) |

---

## F1. The `AUTH_ENABLED` switch

**What it shows:** the one decision every auth path starts from, and the four places that read it. **Starts:** the environment. **Ends:** Clerk mode or local-owner mode.

<!-- diagram: auth-mode-switch -->
```mermaid
flowchart TD
    env["process.env.AUTH_ENABLED"]:::infra
    parse{"isAuthEnabled()<br/><i>src/shared/auth/auth-mode.ts</i>"}:::infra
    on["Clerk mode"]:::ext
    off["Local-owner mode"]:::infra
    typo(["throws: must be true or false"]):::err

    env --> parse
    parse -- "unset, true, 1, yes, on" --> on
    parse -- "false, 0, no, off" --> off
    parse -- "anything else" --> typo

    on --> l1["Root layout: wraps the app in ClerkProvider<br/><i>src/app/layout.tsx</i>"]:::fe
    on --> p1["Proxy: clerkMiddleware()<br/><i>backend/shared/proxy/auth-session.ts</i>"]:::infra
    on --> c1["Composition: ClerkIdentityProvider<br/><i>backend/modules/auth/composition.ts</i>"]:::logic
    on --> a1["(auth) layout: shows the Clerk pages"]:::fe

    off --> l2["No ClerkProvider, no Clerk script, no keys"]:::fe
    off --> p2["Proxy runs the steps without Clerk"]:::infra
    off --> c2["LocalIdentityProvider: every request is 'local:owner'<br/>+ one console warning per process"]:::logic
    off --> a2["/login and /register redirect to /dashboard"]:::fe
    off --> r2["referrals and the Clerk webhook answer 404"]:::infra

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

- **Unset means enabled.** An instance that wrongly asks for sign-in shows a login page; one that wrongly skips it hands its data to anyone. So "off" must be explicit, and missing Clerk keys are an error, never a silent fallback.
- The value is read **per request** everywhere, and the auth module's cache is keyed by it (`auth/composition.ts`). Without that, a running dev server whose `.env` changed would loop between `/login` and `/dashboard`.
- Client components can't read the variable (it isn't `NEXT_PUBLIC_`). They call `useAuthEnabled()`, which the root layout fills from the server.

---

## F2. Registration

**What it shows:** a new account from the sign-up form to its first `users` row. **Starts:** `/register`. **Ends:** the user on `/onboarding` with a provisioned row.

<!-- diagram: auth-registration -->
```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant PX as proxy
    participant SU as Clerk SignUp (/register)
    participant CL as Clerk
    participant ON as /onboarding page guard
    participant API as GET /api/v1/me
    participant GU as GetCurrentUserUseCase
    participant DB as users
    participant WH as POST /api/v1/webhooks/clerk

    U->>PX: GET /register?ref=… (optional)
    PX-->>U: jobak_ref cookie when ref is a valid code
    U->>SU: email/password or OAuth
    SU->>CL: create user, start session
    CL-->>U: session cookie, redirect to signUpFallbackRedirectUrl = /onboarding
    par JIT provisioning (synchronous, first request)
        U->>ON: GET /onboarding
        ON->>API: serverFetch /api/v1/me (cookie forwarded)
        API->>GU: execute()
        GU->>DB: findByExternalId → none
        GU->>CL: loadIdentity → users.getUser(id)
        GU->>DB: upsert (external_id, email, full_name)
        API-->>ON: { user, onboarded: false } → render OnboardingFlow
    and Webhook (asynchronous, may arrive before or after)
        CL->>WH: user.created (Svix-signed)
        WH->>DB: SyncUserUseCase → upsert (same statement, idempotent)
    end
```

- Whichever arrives first creates the row; the other updates it, or does nothing when nothing changed (`WHERE … IS DISTINCT FROM`). The webhook is **not required** for sign-up to work. It matters for updates and, above all, deletions.
- With auth disabled there's no sign-up: the `local:owner` row is provisioned on the first request.
- **Email-link verification finishes in another tab.** The link opens a new tab, which completes sign-up and goes on to the app. The tab where the user started is signed in too, but Clerk's form draws nothing there. `LeaveWhenSignedIn` (`src/frontend/modules/auth/components/`, mounted by `AuthShell` on `/login` and `/register`) waits 1.5s, so Clerk's own redirect goes first in the usual same-tab flow, then sends a signed-in visitor to `redirect_url` (only a path on this site that isn't sign-in or sign-up) or `/dashboard`.

---

## F3. Login and the first dashboard request

<!-- diagram: auth-login -->
```mermaid
flowchart LR
    login["/login → Clerk SignIn<br/><i>src/app/(auth)/login/[[...rest]]/page.tsx</i>"]:::ext
    session["Clerk session cookie set"]:::ext
    dest["signInFallbackRedirectUrl = /dashboard<br/>(or the page that sent them to sign in)"]:::fe
    layout["(protected)/layout.tsx → resolveDashboardAccess()<br/><i>frontend/modules/dashboard/api/dashboard-access.guard.ts</i>"]:::fe
    me["serverFetch GET /api/v1/me"]:::infra
    ok(["DashboardShell"]):::fe
    toOnb(["redirect /onboarding"]):::fe
    toLogin(["redirect /login"]):::fe
    fail(["LoadFailed (retry)"]):::err

    login --> session --> dest --> layout --> me
    me -- "200, onboarded" --> ok
    me -- "200, not onboarded" --> toOnb
    me -- "401" --> toLogin
    me -- "503 / network" --> fail

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

`GET /api/v1/me` is the one route that keeps "nobody is signed in" (401) apart from "couldn't tell" (503). The guard depends on that distinction: a 503 shown as a 401 would send a signed-in user to `/login`, which Clerk would send straight back, in a loop.

The onboarding pages use a twin guard, `resolveOnboardingAccess(step)` (`frontend/modules/onboarding/api/onboarding-access.guard.ts`): `questions` redirects an onboarded user to `/onboarding/ai`; `ai-setup` redirects a not-yet-onboarded user back to `/onboarding`, and a user with a connected AI key on to `/dashboard`.

---

## F4. Every request: verifying the session

<!-- diagram: auth-per-request -->
```mermaid
sequenceDiagram
    autonumber
    participant B as Browser or serverFetch
    participant CM as clerkMiddleware (proxy)
    participant WA as withAuthentication
    participant CP as ClerkIdentityProvider
    participant DB as users

    B->>CM: request with __session cookie
    CM->>CM: verify the session token (Clerk SDK) and attach auth state
    CM->>WA: route runs
    WA->>CP: currentExternalId() → auth()
    Note right of CP: no network: the token was verified locally
    CP-->>WA: userId or null
    WA->>DB: SELECT … FROM users WHERE external_id = $1 (indexed)
    DB-->>WA: row → PublicUser { id, email, fullName, createdAt }
    WA->>WA: ctx.user = PublicUser (externalId deliberately dropped)
```

Token generation, signing and refresh all belong to Clerk. Jobak never mints or parses a token itself; it reads `auth()`. Only the publishable key is passed to `clerkMiddleware`. The SDK reads `CLERK_SECRET_KEY` from the process itself, so the key never travels with the request.

---

## F5. Keeping `users` in step: the Clerk webhook

| Step | Code | Behaviour |
|---|---|---|
| Route | `src/app/api/v1/(integrations)/webhooks/clerk/route.ts` | `withMiddlewares({ label: "webhooks.clerk" })`: no auth, no body schema (the signature covers the raw body). 404 when auth is disabled |
| Verify | `ClerkIdentityWebhook.receive` (`auth/infrastructure/providers/clerk.identity-webhook.ts`) | `verifyWebhook` with `CLERK_WEBHOOK_SIGNING_SECRET`; a bad signature → logged `[auth/clerk-webhook]` → `ValidationError` (400) |
| Translate | same | `user.created` / `user.updated` → `upserted`; `user.deleted` → `deleted`; anything else → `ignored` |
| Apply | `SyncUserUseCase.execute` (`auth/application/use-cases/sync-user.use-case.ts`) | upsert or `DELETE FROM users WHERE external_id = $1`. Deleting cascades to `user_preferences`, `user_job_matches`, `user_cvs`, `referrals`, `user_profiles`, `search_requests`, `user_marketing`; `feedback.user_id` is set to NULL |
| Retry | Clerk | a thrown database error → 503 → Clerk retries. Both writes are idempotent |

---

## F6. Authorization

There are **no roles and no permissions** in Jobak. Every signed-in user has the same capabilities. `ForbiddenError` (403) exists in `backend/shared/exceptions` but nothing throws it. Authorization is three mechanisms:

**1. Route auth modes** (`withMiddlewares({ auth })`, `backend/shared/types/middleware.ts`):

| Mode | Behaviour | Routes |
|---|---|---|
| `required` | no user → 401 before the handler; `user` is never null | 25 handlers: all `ai-settings`, `applicant`, `preferences`, `onboarding`, `referrals` (GET), `ai-tools/*`, `jobs`, `job-titles` |
| `optional` | handler gets the user or `null` | `POST /api/v1/feedback` (attributes when it can), `POST /api/v1/referrals/claim` |
| `none` (default) | nobody looked up | `job-board`, `talent`, `job-fields`, the Clerk webhook, and `GET /api/v1/me` (which does its own lookup to keep 401 and 503 apart) |

**2. Row scoping.** The user id comes only from the session (`ctx.user.id`) and every repository query takes it as a parameter, for example `WHERE user_id = $1`. A route never reads a user id from the body or the URL. Resource ids in URLs (`/applicant/cvs/[id]`, `/jobs/[jobId]/bookmark`) are always combined with the session's user id in the SQL.

**3. Page guards** on the server: `resolveDashboardAccess` (dashboard layout) and `resolveOnboardingAccess` (onboarding pages) redirect by account state ([F3](#f3-login-and-the-first-dashboard-request)). Pages hold no data themselves, so these guards decide *navigation*. The security boundary is the API.

<!-- diagram: auth-authorization -->
```mermaid
flowchart LR
    req(["API request"]):::infra
    mode{"route auth mode"}:::infra
    none["handler runs, user = null"]:::logic
    opt["handler runs, user or null"]:::logic
    reqd{"user?"}:::infra
    e401(["401 unauthorized"]):::err
    handler["handler(user)"]:::logic
    scope["repository query WHERE user_id = user.id"]:::db
    req --> mode
    mode -- "none" --> none
    mode -- "optional" --> opt
    mode -- "required" --> reqd
    reqd -- "no" --> e401
    reqd -- "yes" --> handler --> scope

    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

**Defences next to auth:** JSON-only bodies stop cross-site form posts (`withValidation`, 415); rate limits on key connection (10/min, so stolen keys can't be tested through Jobak), referral claims and title search; AI keys encrypted at rest and never returned.

---

## F7. Logout and session expiry

- **Logout** is Clerk's `<UserButton />` in the dashboard `Topbar` (`frontend/modules/dashboard/components/shell/topbar.tsx`), rendered only when `useAuthEnabled()` is true. No `afterSignOutUrl` is configured, so Clerk's default applies. Jobak keeps no server session to clear.
- **Session expiry** is handled by Clerk's client, which refreshes the short-lived session token in the background. When a session really ends:
  - a **server-rendered page** gets 401 from `/api/v1/me`, and the guard redirects to `/login`;
  - a **client query or mutation** gets an `ApiError` with code `unauthorized`. The UI shows the shared message "Your session has ended. Sign in again." No client code redirects automatically on 401 (verified: only the Apify client checks `unauthorized`, and that's Apify's own token).
- **Local mode** has no logout: every request is the owner.
