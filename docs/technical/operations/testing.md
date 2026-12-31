# Testing

Every test lives in the root `tests/` folder, in one of four levels. The rule in
short is in [AGENTS.md](../../../AGENTS.md) ("Tests"); this page is the full guide.

| Level | Checks | Needs | Runs |
|---|---|---|---|
| **Unit** | pure logic: prompts, parsers, budgets, stores, the runner itself | nothing | `pnpm test`, on every change |
| **Architecture** | the project rules in AGENTS.md, by reading the source | nothing | `pnpm test`, on every change |
| **Integration** | a backend module through its route handlers, against real Postgres | the test Postgres | `pnpm test:integration`, when you touch `db/` or a backend module |
| **E2E** | the built app in Chromium: home → onboarding → dashboard → saved preferences | the test Postgres | `pnpm test:e2e`, before a release or a big UI change |

CI ([`ci.yml`](../../../.github/workflows/ci.yml)) runs all four on every pull
request and push to `staging` and `main`, after lint, along with the docs
portal's own tests (`pnpm test:docs`). Security scanning is a separate
workflow ([below](#security-checks)).

## The folders

```text
tests/
├── unit/                         no database, no network: pure logic, fast
│   ├── backend/<module>/…        mirrors src/backend/modules/<module>/
│   ├── frontend/<module>/…       mirrors src/frontend/modules/<module>/
│   ├── shared/…                  mirrors src/shared/
│   ├── scripts/…                 scripts/ (the migration runner's plan)
│   └── support/…                 the test runner, hooks and safety checks
├── integration/<module>/         a backend module through its routes, real Postgres
│   └── database/                 the migrations themselves
├── architecture/                 one *.test.ts per rule; rules/ holds the checks, lib/ the parser
├── e2e/*.spec.ts                 Playwright
└── support/                      shared helpers (below)
```

A unit test's path mirrors its source: the test for
`src/frontend/modules/job-collection/lib/plans.ts` is
`tests/unit/frontend/job-collection/lib/plans.test.ts`. Tests import the code
under test through the `@/…` alias, and each other relatively. Test-only
helpers and fixtures (a fake storage, a recorded Apify response) live with the
tests, never in `src/`.

## Scripts

| Script | Runs |
|---|---|
| `pnpm test` | unit and architecture tests (fast; what you run while coding) |
| `pnpm test:unit` | unit tests only |
| `pnpm test:architecture` | architecture tests only |
| `pnpm test:integration` | integration tests; needs the test Postgres |
| `pnpm test:e2e` | the Playwright smoke journey; needs the test Postgres |
| `pnpm test:all` | all four |
| `pnpm db:test:up` / `pnpm db:test:down` | starts or stops the test Postgres |

Extra arguments reach the runner: `pnpm test:e2e --headed`,
`pnpm test:e2e tests/e2e/smoke.spec.ts`.

## The test Postgres

Integration and e2e tests need a Postgres 17. [`compose.yaml`](../../../compose.yaml)
has one, `postgres-test`, on port **54329** (so it never clashes with a Postgres
already on 5432), with its data in memory: stopping it wipes it.

```bash
pnpm db:test:up      # docker compose up -d --wait postgres-test (needs Docker Desktop)
pnpm test:integration
pnpm db:test:down
```

The tests find it through `TEST_DATABASE_URL`, which defaults to
`postgres://jobak:jobak@localhost:54329/jobak_test?sslmode=disable`. Set it to
use another server. If the server isn't reachable, the run stops in a few
seconds with `Test database not reachable at <host>:<port>. Start it with: pnpm
db:test:up`. It is never skipped silently.

### Safety rules

The tests can't reach a real database:

- **Every database they create or connect to must have a name ending in
  `_test`.** Anything else stops the run before the first query.
- The runner removes `DATABASE_URL`, `SUPABASE_DB_URL`, the CA certificate
  variables and the `RATE_LIMIT_*` overrides from every test process, sets
  `NODE_ENV=test` (so `.env.local` isn't read) and `AUTH_ENABLED=false`. The
  hooks delete the same variables again in every process they load into, so a
  file run alone from the debugger can't inherit them either
  ([`env.mjs`](../../../tests/support/env.mjs)).
- The test Postgres listens on `127.0.0.1` only: its superuser has a
  well-known password.
- Each integration file points the app's `DATABASE_URL` at its own copy, so the
  app code under test reads exactly what it reads in production.
- The e2e server gets `SUPABASE_DB_URL=""` and blank CA variables on purpose:
  Next only fills a variable from `.env*` files when it's missing, so a blank
  value stops `.env.local` from pointing the e2e app at your real database.

### One template, one copy per file

<!-- diagram: integration-test-databases -->
```mermaid
flowchart LR
  run["pnpm test:integration<br/>(tests/support/run.mjs)"] --> reach{"server<br/>reachable?"}
  reach -- no --> stop["stop: run pnpm db:test:up"]
  reach -- yes --> tpl["build jobak_template_test<br/>compat file + every migration"]
  tpl --> f1["file A: CREATE DATABASE<br/>jobak_1a2b3c4d_test TEMPLATE …"]
  tpl --> f2["file B: its own copy"]
  f1 --> drop1["drop it after the file"]
  f2 --> drop2["drop it after the file"]
```

Once per run, the runner builds `jobak_template_test` from
`db/postgres/000_supabase_compat.sql` plus every `db/supabase/` file, the way
`pnpm db:migrate postgres` would. So **every run proves the migrations apply on
plain Postgres**, and a file that fails stops it with its name. Each test file
then gets its own copy (`useTestDatabase()`, a fast file copy) and drops it at
the end, so files run in parallel without sharing a user, a rate-limit count or
the ~7,600-row seed.

A single file run on its own (the debugger, below) builds the template only if
it's missing, and otherwise reuses it. After adding a migration, run
`pnpm test:integration` once to rebuild it.

## Writing a test

### Unit

```ts
// tests/unit/frontend/job-collection/lib/plans.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";

import { planSites } from "@/frontend/modules/job-collection/lib/plans";

const SEARCH = { title: "Software Engineer", country: "EG", city: "", jobsPerSite: 25 as const };

test("plans only the sites that cover the country", () => {
    const plans = planSites(["linkedin", "naukri", "wuzzuf"], SEARCH, {});
    assert.deepEqual(plans.map((p) => p.entry.id), ["linkedin", "wuzzuf"]);
});
```

`node:test` and `node:assert`, no other framework. A unit test may import a
file that starts with `import "server-only"`: the hooks make that import a no-op.

### Integration

One folder per backend module. Call the route handler with a `Request` through
`call()`, so the real chain runs: `withMiddlewares`, Zod, the use case, the
repository, the SQL.

```ts
// tests/integration/preferences/preferences.test.ts
import { GET, PUT } from "@/app/api/v1/(account)/preferences/route";
import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";

describe("preferences", () => {
    useTestDatabase();   // a fresh copy for this file, dropped after it

    test("PUT then GET round-trips", async () => {
        const saved = await call(PUT, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });
        assert.equal(saved.status, 200);
        const read = await call(GET, { path: "/api/v1/preferences" });
        assert.deepEqual(read.body.preferences, VALID_PREFERENCES);
    });
});
```

- **Who's calling:** with auth off, every request is the local owner. To show
  that user B can't see user A's data, go one level down: create two users
  with `createUser("…")` and call the module's use cases with each id.
- **A happy path, a validation error (400 with `code: "validation"`), and the
  module's own rule**: that's the minimum for a new module.
- **Outside services** (an AI provider, Clerk, Apify) stay out: no `fetch`
  stubbing. Test the part that doesn't call out, or save state through the
  repository as `ai-settings.test.ts` does. Two stand-ins are the exception,
  for services Jobak's own code reads: `clerk.ts` (a local server on
  `CLERK_API_URL`) and `github-skills.ts` (the skills repository's raw files).

Helpers in `tests/support/`:

| Helper | Gives |
|---|---|
| `database.ts` | `useTestDatabase()`; the template and safety checks |
| `http.ts` | `call(handler, { method, path, body, params, headers })` → `{ status, body }` |
| `users.ts` | `createUser(externalId)` → the user's id |
| `jobs.ts` | `seedJob(…)` → a job row to search, save or list |
| `fixtures.ts` | `VALID_PREFERENCES`, `CV_TEXT` |
| `mcp.ts` | `mcpRequest(handler, method, params, { url?, token? })` → `{ status, result, error }`; `callTool(handler, name, args, { url?, token? })` → `{ refused, text, data }` |
| `clerk.ts` | `startFakeClerkApi()`: a Clerk Backend API on 127.0.0.1 for `CLERK_API_URL` (serves `/v1/jwks`, records the rest); `signToken()`, `oauthClaims()`, `sessionClaims()` for Clerk-shaped tokens |
| `github-skills.ts` | `startGitHubSkillsStub({ "cover-letter": { title, latest, content } \| "missing" \| "down" })` → `{ stop() }`: answers the skills repository's raw GitHub URLs in place of `fetch`, every other URL goes through |
| `stubs/next-cache.ts` | `revalidations()`, `resetRevalidations()`: what the route revalidated |
| `stubs/next-headers.ts` | `setCookie(name, value)`, `clearCookies()`: the cookies `cookies()` returns |

### Hooks and stubs

`next/cache` and `next/headers` throw outside a Next request, so the hooks
([`tests/support/hooks.mjs`](../../../tests/support/hooks.mjs)) swap them for the
two stubs above. `server-only` resolves to its empty build. App code is
unchanged. The runner passes `--import tsx --import ./tests/support/hooks.mjs`
to every test process, and so does the debugger.

### Architecture

Each rule in AGENTS.md that lint can't express has a test in
`tests/architecture/`. They parse the source with the TypeScript compiler and
fail with the rule, the file and line, and the guide that explains it:

| Test | Fails when | Guide |
|---|---|---|
| `api-routes` | a route handler isn't `withMiddlewares(…)`, or has its own `try/catch`, `request.json()` or Clerk import | [api.md](../backend/api.md) |
| `route-auth` | a route doesn't state `auth`, or makes it optional / none without being on the public list | [api.md](../backend/api.md) |
| `validation` | a route takes `body` / `query` / `params` without a Zod schema; a `validation/` file holds two schemas or lacks `satisfies z.ZodType<…>` | [api.md](../backend/api.md) |
| `rate-limits` | code calling an outside service has no named rate-limit policy | [rate-limit.md](../backend/rate-limit.md) |
| `ai-providers` | a provider URL, SDK or `fetch` outside `integrations/ai/infrastructure/providers/`; `decryptSecret` outside its one place | [ai-providers.md](../backend/ai-providers.md) |
| `data-fetching` | frontend code calls `fetch` outside `clientFetch` / `serverFetch` and the allowed client files | [data-fetching.md](../frontend/data-fetching.md) |
| `module-shape` | a frontend module has no `index.ts`; a `server.ts` doesn't start with `import "server-only"`; a backend `domain/` imports `infrastructure/` | [architecture.md](../frontend/architecture.md) |
| `mcp-tools` | an MCP tool file isn't listed in `modules/mcp/tools/index.ts`; a tool's `input` takes a user id; the MCP module imports a file inside another module (type-only imports and `composition` are allowed) | [mcp-server.md](../features/mcp-server.md) |
| `test-location` | a test file sits outside `tests/`, or is named so the runner never finds it (only `tests/<level>/**/*.test.ts` and `tests/e2e/*.spec.ts` run) | this page |

Import boundaries (the frontend never imports `src/backend`, modules only
through their entries) are lint's job: `pnpm lint`, also run in CI.

**An exception** is one entry in that rule's test, with its reason:

```ts
const EXCEPTIONS: Exception[] = [
    {
        file: "src/app/api/[[...slug]]/route.ts",
        reason: "the catch-all JSON 404 for unknown /api paths: no auth, input or module to run",
    },
];
```

An exception without a reason fails, and so does one the code no longer needs
("follows the rule now: remove its exception"), so the list stays true. A new
public route goes in `PUBLIC_ROUTES` in `route-auth.test.ts`, with its method
(`{ file, method: "GET", reason }`): the entry excuses that handler only, so a
`DELETE` added later to the same file still has to say `auth: "required"`. Each rule also has a "catches a broken fixture" test, so a
rule that silently stops matching fails too.

### E2E

[`tests/e2e/smoke.spec.ts`](../../../tests/e2e/smoke.spec.ts) is the journey
every change must keep working. `pnpm test:e2e`:

1. rebuilds the template and replaces `jobak_e2e_test` with a fresh copy of
   it, so the owner starts with no preferences;
2. builds the app with sign-in off (`AUTH_ENABLED=false` is fixed at build
   time) and starts it on port 3100 ([`playwright.config.ts`](../../../playwright.config.ts));
3. runs the journey in Chromium, with reduced motion so the app skips its
   animations.

Locators are roles and labels (`getByRole("button", { name: "Continue" })`),
never CSS classes. The journey stops before connecting an AI key, which needs a
real provider account. It is never retried: a retry would reuse a database
the first attempt already changed. Outside CI, an app already running on 3100
is reused, whatever it was built with or connected to: stop it first. The
build also replaces your `.next` folder with a sign-in-off build, so run
`pnpm build` again before `pnpm start` on your own setup. A failure leaves a trace in
`test-results/`: `pnpm exec playwright show-trace <path>`.

## Debugging

VS Code's Run and Debug panel (`.vscode/launch.json`):

- **Tests: debug the current test file**: unit, architecture or integration,
  with the same hooks and environment the runner sets. An integration file
  needs the test Postgres up.
- **Playwright: debug the smoke test**: resets the e2e database, then opens the
  Playwright Inspector on the smoke test.

## Security checks

[`security.yml`](../../../.github/workflows/security.yml) runs apart from CI, so
a slow scan never holds up the tests, and weekly (Mondays 05:00 UTC) on code
nobody touched:

| Job | Checks | A finding |
|---|---|---|
| **CodeQL** | static analysis of the TypeScript: injection, unsafe redirects, prototype pollution, … | appears in the repository's **Security → Code scanning** tab |
| **Secret scan** | gitleaks over the git history the push or PR adds (the whole history on the weekly run) | fails the job; details in the job summary |
| **Dependency review** | pull requests only: a new or upgraded package with a known high or critical vulnerability | fails the job, naming the package and advisory |

Known false positives for gitleaks are in [`.gitleaks.toml`](../../../.gitleaks.toml),
each as narrow as a key name with its reason; a made-up key in a test gets
`// gitleaks:allow` on its line. The weekly `pnpm audit`
([`weekly-audit.yml`](../../../.github/workflows/weekly-audit.yml)) is separate
and unchanged.

Security behaviour that needs real data is an integration test in the module's
folder: a saved AI key never appears in any AI-settings response, and requests
over a limit get `429` with `code: "rate-limited"`.
