# File dependency graph

How the 756 TypeScript files in `src/` depend on each other, measured rather than assumed.

> **A snapshot, taken 2026-12-15** (after PR #11). The numbers came from a one-off extraction that parsed each file with the project's own TypeScript compiler and resolved the `@/` alias from `tsconfig.json`: 756 files, 2,445 import edges. That extractor was retired with the interactive code map, so these figures are not regenerated. The structure (layers, module boundaries, no cycles, no frontend→backend imports) is enforced by `pnpm lint` and still holds; exact counts will drift.

**Related:** [Application lifecycle](application-lifecycle.md) · [Function call chains](../backend/call-chains.md) · [Back to overview](../README.md)

**Edge kinds the extractor records**

| Kind | Meaning | Count in `src/` |
|---|---|---|
| `import` | a runtime `import … from` | most edges |
| `type` | `import type` (erased at build) | counted separately; ignored for cycle detection |
| `reexport` | `export … from` (module `index.ts` / `server.ts` barrels) | |
| `dynamic` | `import()` resolved at run time | 11 (4 backend, 7 frontend) |
| external | an npm package or `node:` built-in | 23 distinct packages |

**Direct vs indirect dependencies:** an edge in the graph is a *direct* import. An *indirect* dependency is any file reachable by following edges. *Function calls* across the HTTP boundary (frontend → API route) are not imports, so they don't appear here; they're mapped in the [endpoint table](request-lifecycle.md#every-api-endpoint).

---

## D1. The layers and the edges between them

**What it shows:** every cross-layer import, aggregated. **Read it:** top (entry points) to bottom (shared code). The dashed line is HTTP, not an import.

<!-- diagram: deps-layers -->
```mermaid
graph TD
    pages["app pages and layouts<br/><i>src/app/** (43 files)</i>"]:::fe
    routes["API route handlers<br/><i>src/app/api/** (32 files)</i>"]:::infra
    proxy["proxy<br/><i>src/proxy.ts</i>"]:::infra
    feMod["frontend modules<br/><i>src/frontend/modules/* (387 files)</i>"]:::fe
    feSh["frontend shared<br/><i>src/frontend/shared/* (45 files)</i>"]:::fe
    beMod["backend modules<br/><i>src/backend/modules/* (156 files)</i>"]:::logic
    beSh["backend shared<br/><i>src/backend/shared/* (43 files)</i>"]:::infra
    shared["shared (both sides)<br/><i>src/shared/* (49 files)</i><br/>contracts, errors, rules"]:::infra

    pages -- "53" --> feMod
    pages -- "14" --> feSh
    pages -- "6" --> shared
    feMod -- "211" --> feSh
    feMod -- "236" --> shared
    feSh -- "3" --> shared
    feMod -. "HTTP: serverFetch / clientFetch" .-> routes
    routes -- "57" --> beMod
    routes -- "36" --> beSh
    routes -- "27" --> shared
    proxy -- "4" --> beSh
    beMod -- "35" --> beSh
    beMod -- "116" --> shared
    beSh -- "6 (inversion)" --> beMod
    beSh -- "5" --> shared

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

**Verified properties**

- **Frontend → backend imports: 0.** No file in `src/app` (outside `api/`) or `src/frontend` imports `src/backend`.
- **Circular dependencies: none.** Tarjan's strongly-connected-components over the runtime edges (`import`, `reexport`, `dynamic`) finds no cycle of any length.
- **`backend/shared` → `backend/modules`: 6 edges.** This is the one place the layering points the wrong way. The shared HTTP layer and the proxy depend on the auth module:

| From (shared) | To (module) | Kind |
|---|---|---|
| `backend/shared/http/middlewares/with-authentication.ts` | `auth/composition.ts` (`getAuthModule`) | import |
| `backend/shared/http/middlewares/with-middlewares.ts` | `auth/domain/entities` (`PublicUser`) | type |
| `backend/shared/types/middleware.ts` | `auth/domain/entities` (`PublicUser`) | type |
| `backend/shared/proxy/auth-session.ts` | `auth/infrastructure/config` | import |
| `backend/shared/proxy/referral-capture.ts` | `auth/infrastructure/config` | import |
| `backend/shared/proxy/referral-capture.ts` | `referrals/domain/referral-code.ts` | import |

The proxy edges are documented and deliberate (`backend/shared/proxy/pipeline.ts`: take only a module's `domain/` files or plain config). The middleware edge is the reason "shared" depends on "auth": authentication is a cross-cutting concern that lives in a feature module.

---

## D2. Backend: modules and their dependencies

**What it shows:** imports from one backend module into another (excluding imports inside a module), plus which shared services each layer leans on. Edge labels name the file imported.

<!-- diagram: deps-backend-modules -->
```mermaid
graph LR
    account["account (5)"]:::logic
    auth["auth (20)"]:::logic
    prefs["preferences (8)"]:::logic
    cat["job-catalogue (7)"]:::logic
    search["job-search (15)"]:::logic
    tools["ai-tools (32)"]:::logic
    integ["integrations (20)"]:::logic
    applicant["applicant (9)"]:::logic
    feedback["feedback (7)"]:::logic
    board["job-board (9)"]:::logic
    refs["referrals (8)"]:::logic
    talent["talent (5)"]:::logic

    account -- "auth/composition.ts" --> auth
    account -- "preferences/index.ts" --> prefs
    tools -- "integrations/index.ts" --> integ
    tools -- "preferences/index.ts" --> prefs
    search -- "preferences/index.ts + domain/job-preferences.ts (type)" --> prefs
    prefs -- "job-catalogue/index.ts" --> cat

    subgraph sharedBE["backend/shared — imports from modules + routes + proxy"]
        http["http (40)"]:::infra
        exc["exceptions (54)"]:::err
        rl["rate-limit (12)"]:::infra
        db["database (17)"]:::db
        crypto["crypto (2)"]:::infra
        html["html (3)"]:::infra
        types["types (10)"]:::infra
        prox["proxy (6)"]:::infra
    end

    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

Numbers in parentheses are files per module, and incoming edges for the shared services. Five modules (applicant, feedback, job-board, referrals, talent) depend on no other module.

**Inside every backend module** the same hexagonal shape repeats, verified by the import graph:

<!-- diagram: deps-module-shape -->
```mermaid
graph LR
    idx["index.ts<br/>(public entry)"]:::logic --> comp["composition.ts<br/>(builds + caches)"]:::logic
    comp --> app["application/*.use-case.ts"]:::logic
    comp --> infra["infrastructure/pg-*.repository.ts"]:::db
    app -- "type only" --> dom["domain/*.repository.ts (ports)<br/>domain/*.ts (rules)"]:::logic
    infra -- "implements" --> dom
    infra --> dbmod["@/backend/shared/database"]:::db
    val["validation/*-schema.ts (zod)"]:::infra -. "imported by route.ts" .-> route["src/app/api/v1/**/route.ts"]:::infra
    route --> idx

    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

The 27 files reached **only** through `import type` are exactly these ports (`domain/*.repository.ts`, `domain/ports*.ts`) plus `backend/shared/types/*`: use cases depend on interfaces, and only the composition root names a `Pg…Repository`.

---

## D3. Frontend: modules and their dependencies

**What it shows:** imports between frontend modules. The project rule allows a module to import another only through `@/frontend/modules/<name>` (`index.ts`) or `…/<name>/server` (`server.ts`); every edge below goes through one of those two entries.

<!-- diagram: deps-frontend-modules -->
```mermaid
graph LR
    tools["ai-tools (101)"]:::fe
    dash["dashboard (14)"]:::fe
    onb["onboarding (53)"]:::fe
    settings["settings (13)"]:::fe
    prefs["preferences (12)"]:::fe
    search["job-search (9)"]:::fe
    refs["referrals (9)"]:::fe
    jc["job-collection (53)"]:::fe
    board["job-board (15)"]:::fe
    mkt["marketing (64)"]:::fe
    auth["auth (4)"]:::fe
    others["feedback (10) · talent (6) · applications (3)<br/>no module dependencies"]:::fe

    tools -- "server.ts (5)" --> dash
    tools -- "index.ts (12)" --> onb
    tools -- "server.ts (5)" --> settings
    jc -- "server.ts" --> dash
    dash -- "index.ts" --> search
    dash -- "index.ts (2)" --> refs
    prefs -- "index.ts (5)" --> onb
    settings -- "index.ts (3)" --> onb
    settings -- "index.ts" --> tools
    settings -- "index.ts" --> jc
    board -- "index.ts" --> mkt
    mkt -- "index.ts (2)" --> auth

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
```

Observations from this graph:

- `onboarding` is a de facto shared library: `ai-tools`, `preferences` and `settings` import its AI-provider list, key-format checks and `useConnectAiKey` from its `index.ts`.
- `settings` ↔ `ai-tools` import each other's `index.ts` (settings → ai-tools, ai-tools → settings/server). That is not a file-level cycle (no cycle exists), but at module level the two depend on each other.

**Frontend shared** usage (incoming edges): `ui` 93 · `api` 69 · `lib` 54 · `components` 27 · `hooks` 13 · `config` 11 · `providers` 10 · `mocks` 5 · `styles` 1.

---

## D4. Code shared by both sides (`src/shared`)

**What it shows:** which side uses each shared folder. These files import nothing from the frontend or backend, so both can use them.

| Folder | Purpose | Used by backend | Used by frontend | Used by app/routes |
|---|---|---|---|---|
| `contracts/` (17 files) | Response and request shapes, API path constants | 52 | 143 (+1 shared) | 27 routes |
| `onboarding/` | Step rules (`validateForCompletion`), run on both sides | 2 | 20 | — |
| `ai/` | `AI_PROVIDER_IDS`, `AI_MODELS`, `AI_DEFAULT_MODELS` | 16 | 12 | — |
| `ai-tools/` | `scanJobPosting`, AI-tell checks, CV text helpers | 13 | 13 | — |
| `routes/` | `SIGN_IN_HREF`, `DASHBOARD_HREF`, … | 3 (proxy) | 14 | 3 |
| `errors/` | `ERROR_MESSAGES`, `ErrorCode` | 2 (`BaseError`, error handler) | 2 (`ApiError`, `fetch-result`) | — |
| `auth/` | `isAuthEnabled`, `clerkPublishableKey` | 1 | — | 3 layouts |
| `countries/`, `preferences/`, `credentials/`, `job-categories/`, `referral/` | Lookup data and small rules | 1–2 each | 1–7 each | — |

<!-- diagram: deps-contracts -->
```mermaid
graph LR
    fe["frontend api/*.api.ts, loaders<br/>(types + API_PATH constants)"]:::fe --> c["src/shared/contracts/*.ts"]:::infra
    rt["route.ts handlers<br/>(return types)"]:::infra --> c
    val["backend validation/*-schema.ts<br/>satisfies z.ZodType of the contract"]:::logic --> c
    uc["use cases (response types)"]:::logic --> c

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

---

## D5. External dependencies

**What it shows:** every npm package imported from `src/`, and how many files import it.

| Package | Files | Where | Runtime |
|---|---|---|---|
| `react` | 114 | frontend | browser + server |
| `lucide-react` | 96 | frontend UI icons | browser |
| `next` (`next/server`, `next/navigation`, `next/headers`, `next/cache`, …) | 80 | everywhere | server + browser |
| `server-only` | 72 | backend + server loaders | build-time guard |
| `zod` | 27 | backend validation, `github-skill.repository.ts` | server |
| `@clerk/nextjs` | 9 | root layout, proxy, auth module, login/register, Topbar | server + browser |
| `@tanstack/react-query` | 6 | `frontend/shared/api`, providers, job-collection | browser |
| `jspdf`, `docx` | 3, 2 | ai-tools export (dynamic `import()`) | browser |
| `pdfjs-dist`, `mammoth` | 1, 1 | `ai-tools/shared/lib/read-cv-file.ts` (dynamic) | browser |
| `livekit-client` | 2 | `ai-tools/interview-prep` | browser |
| `pg` | 2 | `backend/shared/database` | server |
| `clsx`, `tailwind-merge`, `class-variance-authority`, `@radix-ui/react-slot` | 1 each | `frontend/shared/lib/cn.ts`, `ui/button.tsx` | browser |
| `node:crypto` | 2 | `applicant/domain/saved-cv.ts` (CV content hash), `onboarding/api/onboarding.loader.ts` (server loader) | server |
| `node:fs`, `node:tls` | 1 each (+ tests) | `backend/shared/database/ssl.ts` (CA certificate) | server |
| `node:test`, `node:assert` | 36 | the 36 `*.test.ts` files (moved to `tests/unit/` on 2026-12-21) | test only |

`country-flag-icons`, listed in `package.json` dependencies, has no import in `src/` (only a mention in a comment in `src/shared/countries/countries.ts`). It is used by `scripts/countries/generate-countries.ts` to generate `public/flags/`, so it could be a dev dependency.

---

## D6. Dead code and test-only code

Reachability is computed from the real entry points (`src/proxy.ts` and every file in `src/app/`), following all edge kinds.

**Files no entry point reaches (1)**

- `src/backend/modules/auth/domain/ports/index.ts`: a barrel nothing imports; the ports are imported by their own paths.

**Exported functions and constants nothing imports (selected, as of the snapshot)**

| Symbol | File | Note |
|---|---|---|
| `loadAiAccess`, `AiAccess` | `frontend/modules/ai-tools/api/ai-access.loader.ts` | exported from `ai-tools/server.ts` and named in comments as the gate's source, but no page calls it. Each tool loader repeats `ai === null \|\| ai.connected.length > 0` |
| `RunButton`, `useSimulatedRun` | `frontend/modules/ai-tools/shared/components/tool-parts.tsx` | never referenced, even inside the file |
| `isAiProvider`, `isCredentialProvider` | `frontend/modules/onboarding/ai/provider-keys.ts` | never referenced |
| `isFeedbackCategory` | `shared/contracts/feedback.ts` | never referenced |
| `WORLDWIDE` | `shared/countries/countries.ts` | never referenced |
| `ForbiddenError` | `backend/shared/exceptions/types/forbidden-error.ts` | exported, never thrown: the app has no roles or permission checks |
| `AuthModule.identity`, `IdentityProvider.kind` | `backend/modules/auth/composition.ts`, `…/identity-provider.port.ts` | documented "for the DAL", which no longer exists |

About 140 other exports are used only inside their own file or only as types (`*Module` interfaces, prop types). That's harmless, and they're left out here.

**Test-only modules:** at this snapshot, `test-storage.ts` in `job-collection/lib` and `ai-tools/interview-prep/lib` were imported only by tests; since 2026-12-21 they live with the tests in `tests/unit/` ([Testing](../operations/testing.md)). The 36 test files then sat beside the code they test: 11 in `frontend/modules/job-collection/`, 9 in `frontend/modules/ai-tools/interview-prep/`, 6 in `frontend/modules/ai-tools/shared/` (company research), 8 in `backend/modules/ai-tools/`, 1 in `shared/ai-tools/` and 1 in the backend account module.

---

## Keeping it honest

The boundaries this page describes are checked on every `pnpm lint` (`eslint.config.mjs`: no `src/backend` from the frontend, module entries only, `shared` imports no module). When a module is added or a boundary moves, update the diagrams here by hand; the counts are a dated snapshot.
