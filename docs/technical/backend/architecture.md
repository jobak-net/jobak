# Backend architecture

How the server side of Jobak is built: what a module is made of, how modules are wired together and reach each other, and what every request goes through before it reaches one. This page is the overview. The details live in the documents it links to.

**Related:** [API routes](api.md) · [Call chains](call-chains.md) · [Database](database.md) · [AI providers](ai-providers.md) · [Rate limiting](rate-limit.md) · [Auth](auth.md) · [Proxy](proxy.md) · [Dependency graph](../system/dependency-graph.md#d2-backend-modules-and-their-dependencies) · [Back to technical overview](../README.md)

---

## The shape

The backend is the half of the modular monolith that touches data and outside services. It has three parts:

- **`src/app/api/v1/**/route.ts`**: 31 thin route files, each one `withMiddlewares(options, handler)`. They decide *who may call what with which input*, and nothing else.
- **`src/backend/modules/<name>/`**: 12 feature modules, each with its own use cases, domain types and Postgres repositories.
- **`src/backend/shared/`**: the platform every module uses: the middleware chain, the exceptions, the database helpers, rate limiting, encryption, HTML sanitising, and the proxy steps.

Nothing in `src/frontend` or the pages imports any of it (lint-enforced, 0 such imports in the graph). The frontend reaches the backend over HTTP only.

<!-- diagram: backend-shape -->
```mermaid
flowchart LR
    caller(["HTTP request<br/>browser or serverFetch"]):::fe
    subgraph routes["src/app/api/v1"]
        route["route.ts<br/>withMiddlewares({ label, auth, rateLimit, body, query, params }, handler)"]:::infra
    end
    subgraph shared["src/backend/shared"]
        mw["http/middlewares<br/>error → auth → rate limit → validation"]:::infra
        exc["exceptions/<br/>BaseError + 12 types"]:::err
        db["database/<br/>query, queryOne, transaction"]:::db
        rl["rate-limit/<br/>named policies"]:::infra
        crypto["crypto/<br/>encryptSecret, decryptSecret"]:::infra
    end
    subgraph mod["src/backend/modules/name"]
        comp["composition.ts<br/>getNameModule()"]:::logic
        app["application/<br/>use cases"]:::logic
        dom["domain/<br/>types, rules, ports"]:::logic
        infra["infrastructure/<br/>Pg repositories, adapters"]:::db
        val["validation/<br/>zod schemas"]:::infra
    end
    pg[("Postgres")]:::db
    ext(["Clerk · AI providers · GitHub"]):::ext

    caller --> route --> mw
    route -. "schemas" .-> val
    route --> comp --> app --> dom
    comp --> infra
    infra -. "implements ports" .-> dom
    infra --> db --> pg
    infra --> ext
    app -. "throws" .-> exc
    mw -. "maps to { error, code }" .-> exc
    infra --> rl

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

**Starts:** an HTTP request. **Ends:** Postgres or an outside service. **Notes:** a route never touches a repository. It asks the module's composition root for a use case and calls `execute`.

---

## The modules

| Module | What it owns | Main tables / services |
|---|---|---|
| `account` | who the signed-in viewer is and how far they got (`GET /me`) | reads `auth` and `preferences` through ports |
| `auth` | the identity provider switch (`AUTH_ENABLED`), just-in-time user provisioning (`resolveUser`, shared with MCP tokens), the Clerk webhook | `users`, Clerk |
| `preferences` | job preferences, onboarding completion, the shared step rules on the server | `user_preferences` |
| `job-catalogue` | job fields and the job-title catalogue (search and canonical titles) | `job_fields`, `job_titles` |
| `job-search` | the user's matched jobs, bookmarks, the onboarding setup steps | `jobs`, `user_job_matches`, `sources`, `regions` |
| `job-board` | the public job board | `jobs`, `companies`, `sources`, `regions` |
| `talent` | the public talent table | `public_talent` view |
| `applicant` | the name and the CVs a user applies with | `user_preferences.applicant_name`, `user_cvs` |
| `integrations` | the user's AI providers, keys and models; the AI client factory | `user_preferences` (encrypted keys), AI providers |
| `ai-tools` | cover letter, CV review, CV tailor, HR email; skills; company pages | GitHub (skills), AI providers through `integrations` |
| `referrals` | referral links and attribution | `referrals`, `users` |
| `mcp` | the MCP tools AI assistants call at `/api/mcp` ([guide](../features/mcp-server.md)); no data of its own | `job-search`, `preferences`, `applicant` through their entries; `auth.resolveUser` |
| `feedback` | the public feedback form | `feedback` |

Interview practice, job collection and the Steel reads behind company research have **no backend module**: they run in the user's browser on the user's own accounts ([data flow E5](../system/data-flow.md#e5-browser-only-data-apify-livekit-and-steel)).

---

## Inside a module

Every module follows the same folders. A module uses only the ones it needs:

| Folder | Holds | Rule |
|---|---|---|
| `composition.ts` | `getNameModule()`: builds the use cases with their repositories | the only file that names concrete implementations |
| `index.ts` | the module's public entry: `getNameModule` and the types others may use | other modules and routes import this, never a file inside |
| `application/` | use cases: one class per action, `execute(...)` | no SQL, no `fetch`; throws exceptions from `backend/shared/exceptions` |
| `domain/` | types, pure rules, and **ports** (interfaces the use cases need) | no I/O |
| `infrastructure/` | `Pg*Repository` classes and adapters to outside services | implements the ports; the only place with SQL |
| `validation/` | zod schemas, one per file, tied to the shared contract with `satisfies z.ZodType<…>` | used by the route's `body` / `query` / `params` |

### Composition roots

Each `composition.ts` builds its module once per process and caches it on `globalThis`, under a `VERSION` number:

```ts
const VERSION = 2;
export function getPreferencesModule(): PreferencesModule {
  if (!cache.preferencesModule || cache.preferencesModuleVersion !== VERSION) {
    cache.preferencesModuleVersion = VERSION;
    const repository = new PgPreferencesRepository();
    const catalogue = getJobCatalogueModule();
    const titles: TitleCatalogue = { resolve: (list) => catalogue.resolve.execute(list) };
    cache.preferencesModule = {
      get: new GetPreferencesUseCase(repository),
      completeOnboarding: new CompleteOnboardingUseCase(repository, titles),
      // …
    };
  }
  return cache.preferencesModule;
}
```

The cache survives Next's dev-server reloads, so bumping `VERSION` is how a running dev server picks up a changed module. `account` and `job-catalogue` have no `VERSION` yet ([observation 6](../README.md#6-critical-observations)).

### Modules talking to each other

A use case that needs another module asks for a **port**, a small interface in its own `domain/`. The composition root answers it with the other module's use case, as `preferences` does above with the job catalogue. The graph of who answers whom is [dependency graph D2](../system/dependency-graph.md#d2-backend-modules-and-their-dependencies). One exception: `job-search` imports a `preferences` domain type directly.

---

## Every request: the middleware chain

`withMiddlewares` (`src/backend/shared/http/middlewares/with-middlewares.ts`) wraps each handler in the same four layers, outer to inner:

1. **`withErrorHandler(label)`**: catches everything. A `BaseError` becomes its status and `{ error, code, detail? }`. Anything else is logged as `[api] <label> failed` and answered 503.
2. **`withAuthentication(mode)`**: `required`, `optional` or `none`. Resolves `ctx.user` through the auth module, provisioning the `users` row on the first request after sign-up.
3. **`withRateLimit(policy)`**: only if the route names a policy. A fixed window per user or IP in Postgres, which fails open.
4. **`withValidation({ body, query, params })`**: content type, JSON parse, zod.

Then the handler returns a plain value, sent as JSON with `Cache-Control: no-store`. Routes never contain `try/catch`, auth checks or `request.json()`. Full walk-through: [request lifecycle R1](../system/request-lifecycle.md#r1-an-api-request-through-withmiddlewares) and [call chain C1](call-chains.md#c1-withmiddlewares-builds-the-chain).

---

## Outside services

| Service | Reached from | Guard |
|---|---|---|
| **Clerk** | `auth/infrastructure/providers/clerk.*` | the `AUTH_ENABLED` switch; webhook signatures checked by `verifyWebhook` |
| **AI providers** (Anthropic, OpenAI, Gemini, Groq) | only `integrations/ai/infrastructure/providers/*`, loaded by a dynamic `import()` in the factory | the user's own encrypted key; `enforceRateLimit(provider, userId)` before every call |
| **GitHub** (skills) | `ai-tools/skills/infrastructure/github-skill.repository.ts` | `enforceRateLimit("skills-github", "global")`; cached 5 minutes |

The rules for adding a provider or a rate-limit policy are in [AI providers](ai-providers.md) and [rate limiting](rate-limit.md).
