# Design: plain Postgres for self-hosting, and a tests folder

Date: 2026-12-21 · Status: draft for approval (builder-checked) · Branch: `chore/debugging-and-tests`

## Why

Jobak is going to be self-hostable: a Dockerfile (next round) and a plain Postgres database instead of Supabase. The database has to work on plain Postgres before anything can be packaged. The project also needs tests it can trust at three levels: units, modules against a real database, and the app in a browser. Today the 36 test files (456 tests) sit next to the code, there are no integration or e2e tests, and `pnpm test` uses a `--test` glob that Node 20 (CI's version) doesn't support.

Done in this round, already: `.vscode/launch.json` skips `node_modules` (any depth, which covers pnpm's `.pnpm` paths), Node's internals and Turbopack's runtime in every configuration, so stepping into a `console.log` steps over it, and it has a "debug the current test file" configuration.

## Goals

- `db/postgres/` makes the existing Supabase migrations run unchanged on plain Postgres.
- One migration history: every new migration is written once, in `db/supabase/`, and must work on both.
- A root `tests/` folder with `unit/`, `integration/`, `architecture/` and `e2e/`, each organised by module.
- The project rules in AGENTS.md checked by tests, so a new feature that doesn't follow the architecture, or Jobak's own security rules, fails CI with the rule's name.
- A separate security workflow that scans for leaked secrets, vulnerable dependencies and risky code.
- Integration tests run the backend modules against a real Postgres (Docker), built from `db/postgres` plus every migration, so a migration that breaks plain Postgres fails the tests.
- CI runs lint and all four levels on Node 20.

## Non-goals

- The app's Dockerfile and a self-hosting guide (next round). This round adds only a Postgres service for tests.
- Removing Supabase, or changing how the hosted app connects to it.
- Making the RLS policies mean anything on plain Postgres. The app connects as the database owner, which bypasses RLS on both; the policies are kept only so the migrations apply.
- Covering every route or screen. Each module gets a first set of tests; more come with later work.

## Anti-goals (a failure even if it "works")

- A test that writes to a real database (Supabase, a dev database). Integration tests refuse to run unless the target database's name ends in `_test`.
- Losing a test: all 456 current tests (the 36 `src/**/*.test.ts` files `pnpm test` runs today) still run and pass after the move. The 3 `docs/site/**/*.test.mjs` files belong to the docs portal, run by `pnpm test:docs`, and stay where they are.
- The app under test reaching a real database through a leftover `SUPABASE_DB_URL` (see Safety).
- A migration that runs on Supabase but not on plain Postgres reaching `staging` unnoticed.
- Two migration histories that can drift.

## Approaches considered

1. **A compatibility file plus one shared history.** *Chosen by the developer.* `db/postgres/000_supabase_compat.sql` creates what Supabase provides, and the runner applies the Supabase migrations after it. One history, and the tests prove it works on both. Cost: a self-hosted database carries unused policies and roles, and Supabase-only features need a guard (as `022` already does for the `extensions` schema).
2. **A separate consolidated schema** for plain Postgres, with each change written twice. Rejected: the two histories drift.
3. **A neutral `db/migrations/`** shared by both. Rejected: it renames files the runner has already recorded as applied on the live database.

For the integration database, the developer chose **Docker** (a Postgres service in compose and in CI) over an embedded Postgres package.

## The database: `db/postgres/`

```text
db/
├── supabase/                     unchanged: the one migration history
└── postgres/
    ├── README.md                 what this is, how to run it, the rule for new migrations
    └── 000_supabase_compat.sql   what Supabase provides that the migrations rely on
```

`000_supabase_compat.sql` creates, idempotently (each `CREATE ROLE` in a `DO` block that ignores `duplicate_object`, since roles are shared by the whole server):
- roles `anon`, `authenticated`, `service_role` (NOLOGIN), so `GRANT … TO` and `CREATE POLICY … TO` work;
- schema `auth`, table `auth.users (id uuid PRIMARY KEY)`, and `auth.uid()` returning NULL (or the `request.jwt.claim.sub` setting when set, as Supabase does), so the early foreign keys and policies apply, and `014` can drop them as it does on Supabase;
- schema `extensions`, so `022`'s guarded `CREATE EXTENSION … WITH SCHEMA extensions` takes the same path as on Supabase.

It is applied only by the `postgres` target, and it guards itself too: it stops with an error if the role `supabase_admin` exists, so it can never overwrite the real `auth` schema on a Supabase database. *(My call.)*

**Privileges:** the user that runs the migrations must be able to create roles and extensions (a superuser, or `CREATEROLE` plus database owner). The official image's user is a superuser, so the tests and the next round's compose file have it; `db/postgres/README.md` states it for anyone using their own server. *(My call.)*

`pg_trgm` and `citext` are standard contrib extensions, shipped in the official `postgres` image. `NOTIFY pgrst, …` is harmless without PostgREST.

**Migration runner** (`scripts/db/migration.ts`): a second target, `postgres`, connecting with `DATABASE_URL`. It applies the tracking tables first, then `db/postgres/*.sql`, then `db/supabase/*.sql` in their existing order, all recorded in the same `_migrations` / `_seed_migrations` tables. The runner's apply logic becomes an exported function (`applyMigrations(target, url)`) the tests call, and the file runs `main()` only when it is the script being run; the CLI stays as it is. The `supabase` target is unchanged.

**The app's connection** (`src/backend/shared/database/connection.ts`): reads `DATABASE_URL`, and falls back to `SUPABASE_DB_URL`, so every existing setup keeps working. If both are set to different values it refuses to start and names both, so a platform that injects its own `DATABASE_URL` can never silently take over the hosted app's database. *(My call.)* The error message for neither set names both.

**SSL:** `ssl.ts` already treats `localhost` and `sslmode=disable` as plain. The test, CI and (next round) compose URLs carry `?sslmode=disable`, so a container host name like `postgres` works without a new rule. Renaming the `SUPABASE_DB_CA_CERT*` variables waits for the Dockerfile round. *(My call.)*

**Postgres version:** the tests and CI use `postgres:17`, which is what new Supabase projects run.

**New-migration rule** (in `db/supabase/README.md`, `db/postgres/README.md` and AGENTS.md): a migration must apply on plain Postgres with the compat file; `pnpm test:integration` checks it. If it truly needs a Supabase-only feature, guard it the way `022` does.

## The tests: `tests/`

```text
tests/
├── unit/                         no database, no network: pure logic, fast
│   ├── backend/<module>/…        mirrors src/backend/modules/<module>/
│   ├── frontend/<module>/…       mirrors src/frontend/modules/<module>/
│   └── shared/…                  mirrors src/shared/
├── integration/                  a backend module through its route handlers, against real Postgres
│   └── <module>/*.test.ts
├── architecture/                 the AGENTS.md rules, checked by reading the source (no database)
│   └── <rule>.test.ts
├── e2e/                          the running app in a browser (Playwright)
│   └── *.spec.ts
└── support/                      helpers shared by the tests
    ├── database.ts               the test databases: template, per-file copies, the safety checks
    ├── hooks.mjs                 module hooks: "server-only", next/cache, next/headers (see below)
    └── run.mjs                   finds and runs test files (works on Node 20, which lacks --test globs)
```

- **Unit:** the 36 existing files move here with `git mv` (history kept), into the folder mirroring their source path. Their imports become `@/…` aliases, which tsx resolves through `tsconfig.json`. The count of tests before and after the move is the same: 456.
- **Integration:** one folder per backend module that uses the database. That's `applicant`, `auth`, `feedback`, `integrations`, `job-board`, `job-catalogue`, `job-search`, `preferences`, `referrals` and `talent`. Each starts with tests of its main routes, called as the route handler functions (`GET`, `PUT`, …) with a `Request`. That runs `withMiddlewares`, Zod validation, the use case, the repository and the SQL, with `AUTH_ENABLED=false` (the local owner). The point is that the real chain runs against real tables: a happy path, a validation error, and the module's key rule (for example, preferences' location shape check). Modules with no database (`account`, `ai-tools`) get no integration folder for now. Settled after the review, each *my call*:
  - **Next's request scope.** Some handlers call `revalidatePath` (`next/cache`) or `cookies()` (`next/headers`), which throw outside a Next request. The test hooks replace those two modules with small stand-ins: `revalidatePath` records its calls (a test can assert it ran), `cookies()` reads and writes an in-memory jar the test can set. App code is unchanged. Testing over HTTP against a running app is the e2e level's job.
  - **One user.** With auth off every request is the local owner, so a route-level test can't show that user B can't see user A's data. Isolation is tested one level down, through the module's use cases and repositories with two user ids, in the same integration folder. Clerk mode, 401s and the Clerk webhook's signature check stay out of this round.
  - **Outside services.** Routes that call an AI provider, Clerk, Svix or another outside API are out of this first set (for `integrations`: reading and removing AI settings are in; saving a key, which checks it with the provider, is out). No `fetch` stubbing.
  - **Rate limits** live in Postgres; each test file has its own database (below), so counts never leak between files.
  - Each test file closes its pool at the end, or `node --test` waits forever.
- **E2E:** `tests/e2e/smoke.spec.ts` (the path CI already names) runs a production build (`next build`, then `next start`) made with `AUTH_ENABLED=false`, since the auth mode is fixed at build time, against its own test database. It starts from an empty user: opens the home page, goes through onboarding, reaches the dashboard, and saves job preferences. Playwright runs Chromium only and starts the app itself (`webServer`). `pnpm test:e2e` prepares the database *before* Playwright starts, so the app never starts against an empty one. In CI this is a second build of the app, which costs a few minutes. *(My call.)*
- **Databases and safety** *(my call)*:
  - `TEST_DATABASE_URL` names the server to use; its database name must end in `_test` (default `jobak_test`).
  - Once per run, `run.mjs` builds a template database, `jobak_template_test`: the compat file plus every migration, applied once. Each test file gets its own copy (`CREATE DATABASE jobak_<random>_test TEMPLATE …`, a fast file copy) and drops it at the end. So files run in parallel without sharing a user or a rate-limit counter, and the ~7,600-row seed isn't re-applied per file.
  - Every database it creates or connects to must end in `_test`; anything else stops the run.
  - The app code under test reads `DATABASE_URL`. `run.mjs` and the e2e setup set `DATABASE_URL` to the test copy, and remove `SUPABASE_DB_URL` (and the other database variables) from the environment of every process they start. `database.ts` checks again, before the first query, that the pool's URL is a `_test` database. Tests don't load `.env.local`.
- **Module hooks** (`support/hooks.mjs`, registered with `node:module`'s `register`, available on Node 20.6+): `server-only` resolves to its empty build, and `next/cache` / `next/headers` to the stand-ins above. `run.mjs` passes `--import tsx --import ./tests/support/hooks.mjs`; the debug configurations pass the same two. `engines` stays `>=20.9.0`.

## Architecture and security rules: `tests/architecture/`

ESLint (`eslint.config.mjs`) already enforces the import boundaries: the frontend never imports `src/backend`, a module is entered only through `index.ts` / `server.ts`, and `shared` never imports a module. CI doesn't run `pnpm lint` today, so a pull request can break them unnoticed. **CI gets a lint step.**

The architecture tests cover the rules lint can't express. They read the source with the TypeScript compiler API (already a dependency), run with the unit tests (no database, fast), and each failure names the rule, the file, and the guide in `docs/technical/` that explains it:

| Rule (AGENTS.md) | The test fails when |
|---|---|
| API routes | a `route.ts` under `src/app/api` exports a handler not wrapped in `withMiddlewares`, or has its own `try/catch`, `request.json()` or auth check (the catch-all 404 route is the one listed exception) |
| Auth on routes | a route's `withMiddlewares` options don't state `auth` explicitly, or say it isn't required while the route isn't on the short, fixed list of public routes kept in the test |
| Validation | a route takes `body`, `query` or `params` without a Zod schema; a file in a module's `validation/` holds more than one schema or lacks `satisfies z.ZodType<…>` |
| Rate limits | a route or use case calling an outside service has no named rate-limit policy |
| AI providers | a provider URL, SDK import or `fetch` to one appears outside `integrations/ai/infrastructure/providers/`; `decryptSecret` is used outside the one allowed place |
| Data fetching | frontend code calls `fetch` outside `clientFetch` / `serverFetch` and the three allowed client files (Apify, Steel, LiveKit) |
| Module shape | a frontend module has no `index.ts`; a `server.ts` doesn't start with `import "server-only"`; a backend module's `domain/` imports its `infrastructure/` |

Each rule may have a short list of allowed exceptions, written in the test with the reason next to each. A new exception is a visible change in review, never a silent one. *(My call: plain tests over a tool like dependency-cruiser, because most of these rules aren't about imports, and the import ones lint already covers.)*

**Security behaviour** that needs real data is an integration test in the module's folder: an AI key saved in the test database never appears in any AI-settings response, and requests over a route's limit get `429` with the error code from `error-codes.ts`. *(My call: the starting set; more come with later work.)*

**The security workflow** (`.github/workflows/security.yml`, new, separate from CI so a slow or noisy scanner never holds up the tests). Jobak's repository is public, so all of these are free:
- **CodeQL** (JavaScript/TypeScript) on pull requests, pushes to `main` / `staging`, and weekly; findings appear in GitHub's Security tab.
- **Secret scanning** with gitleaks on pull requests and pushes; a leaked key fails the run.
- **Dependency review** on pull requests: a new or upgraded package with a known high or critical vulnerability fails it.
- The existing `weekly-audit.yml` (`pnpm audit` sent to n8n) is unchanged.

## Running them

| Script | Runs |
|---|---|
| `pnpm test` | unit and architecture tests (fast; what you run while coding) |
| `pnpm test:unit` | unit tests only (CI's placeholder uses it) |
| `pnpm test:architecture` | architecture tests only |
| `pnpm test:integration` | integration tests; needs the test Postgres |
| `pnpm test:e2e` | Playwright smoke; needs the test Postgres |
| `pnpm test:all` | all four |
| `pnpm db:test:up` / `db:test:down` | starts or stops the test Postgres (`docker compose`) |

The test Postgres is a `postgres:17` service in a root `compose.yaml`, on port 54329 (so it doesn't clash with a local Postgres), with `TEST_DATABASE_URL=postgres://jobak:jobak@localhost:54329/jobak_test` as the default. The next round adds the app's own service to the same file. If the database isn't reachable, the integration and e2e runs stop with one message saying to run `pnpm db:test:up` (Docker Desktop must be installed). They are not skipped silently.

**Debugging:** the existing "debug the current test file" launch configuration also works for integration tests, using the same hooks and `TEST_DATABASE_URL`. A second configuration runs Playwright in debug mode.

**CI** (`.github/workflows/ci.yml`, Node 20): a `postgres:17` service container; steps for lint, unit, architecture, integration, Playwright install, and e2e. They replace the commented placeholders, and the `TEST_USER_*` secrets are no longer needed.

## Documentation

- `docs/technical/operations/testing.md` (new): the three levels, the folders, the scripts, the safety rule, debugging, and how to add a test for a module.
- `db/postgres/README.md`, and the new-migration rule in `db/supabase/README.md`.
- AGENTS.md: a short "Tests (project rule)" section (where a test goes, that migrations must pass `test:integration`, and that the architecture tests check the rules above, with exceptions listed in the test).
- `docs/technical/operations/testing.md` also covers the architecture tests and the security workflow (what each scanner checks, where findings appear).
- `docs/technical/operations/quickstart.md` and `scripts.md`: the new scripts. Rebuild the docs portal (`node docs/site/tools/build.mjs`).

## Left to the builder

- How the runner orders `db/postgres` before `db/supabase` while the tracking tables come first.
- The exact first tests per module (the main routes, a validation error, the key rule, an isolation test where the module holds per-user data), and the exact e2e steps.
- How `run.mjs` builds the template and hands each file its database (an environment variable, or a setup file).
- Playwright's version and config details.
- How each architecture rule is detected in the syntax tree, and the starting exception lists (found by running the rules over today's code: a rule today's code breaks is either a real finding, reported to the developer, or a listed exception with its reason).
- The pinned versions of the CodeQL, gitleaks and dependency-review actions.

Docker isn't installed on the machine this was designed on. The integration and e2e runs can be checked there only once Docker Desktop is installed, and in CI.
