# Plain Postgres and the tests folder: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Supabase migrations run on plain Postgres, and give Jobak a root `tests/` folder with unit, architecture, integration and e2e tests, plus lint and a security workflow in GitHub Actions.

**Architecture:** `db/postgres/000_supabase_compat.sql` supplies what Supabase provides. The migration runner gets a `postgres` target that applies it before the one shared history in `db/supabase/`. A small runner (`tests/support/run.mjs`) runs each level with Node's test runner, under module hooks that let plain Node load `server-only`, `next/cache` and `next/headers`. Integration tests call the route handlers in-process against a per-file copy of a migrated template database in Docker. Architecture tests read the source with the TypeScript compiler API.

**Tech Stack:** Node 20 (`node:test`, `node:module` `register`), tsx, TypeScript compiler API, `pg`, Postgres 17 (Docker), Playwright (Chromium), GitHub Actions (CodeQL, gitleaks, dependency-review).

**Spec:** `docs/technical/design-records/specs/2026-12-21-self-hosted-postgres-and-tests.md`

## Global Constraints

- Node: CI uses Node 20; `engines.node` stays `>=20.9.0`. No `--test` globs (Node 21+): `run.mjs` finds files itself.
- The test Postgres is `postgres:17`, compose service `postgres-test`, on host port `54329`.
- `TEST_DATABASE_URL` defaults to `postgres://jobak:jobak@localhost:54329/jobak_test?sslmode=disable`.
- Every database a test creates or connects to has a name ending in `_test`. Anything else stops the run.
- The processes the tests start never see `SUPABASE_DB_URL`, `SUPABASE_DB_CA_CERT`, `SUPABASE_DB_CA_CERT_PEM` or any `RATE_LIMIT_*` variable. Tests never load `.env` or `.env.local`.
- Integration and e2e run with `AUTH_ENABLED=false` and `NODE_ENV=test`. `ENCRYPTION_SECRET` is a fixed 64-hex test value.
- Test files are `*.test.ts` (node:test) except e2e, which is `*.spec.ts` (Playwright).
- App code is not changed to make tests pass, except where a task says so: `connection.ts`, `migration.ts`, the lint fixes, and `auth: "none"` on three routes.
- AGENTS.md rules hold for all new code: the frontend never imports `src/backend`, routes go through `withMiddlewares`, and so on.
- The 456 tests that `pnpm test` runs today all still run and pass after the move.
- **Docker:** Tasks 5–9 need a running Docker. Before Task 5, run `docker version`. If it fails, stop and ask the developer to install and start Docker Desktop. It isn't installed on the machine this was planned on.
- **Commits:** the developer commits. The "Commit point" steps give the message to use. Stage the files, and commit only if the developer said so when execution started.
- After any change under `docs/` or AGENTS.md, run `node docs/site/tools/build.mjs`. It must end with `links: all relative links and anchors resolve`.

## Review Focus

1. **A developer's shell or `.env.local` points at the real database** (`SUPABASE_DB_URL`, or `DATABASE_URL` without `_test`) when they run `pnpm test:integration`. The run must refuse before any query, and name the variable. Pinned in Task 5: `refuses a DATABASE_URL whose database doesn't end in _test`, and `testEnv strips SUPABASE_DB_URL`.
2. **Docker isn't running.** `pnpm test:integration` must stop within about 10 seconds with the one message naming `pnpm db:test:up`, not hang and not skip. Pinned in Task 5: `unreachable server fails fast with the db:test:up hint`.
3. **Windows paths.** The developer works on Windows, so `findTestFiles` must return every file on any path separator, and the hooks must resolve on `file:///C:/…` URLs. Pinned in Task 2: `findTestFiles finds nested files` (it runs on the Windows dev machine), and the hooks test runs there too.
4. **A route added later in a new route-group folder**, for example `src/app/api/v1/(billing)/…`, must still be checked. The architecture tests walk `src/app/api` and never use a fixed list of routes. Pinned in Task 8: each rule's "catches a broken fixture" test, and a fixture path inside a new group.
5. **A migration that uses a Supabase-only feature.** Applying the template must fail and name the file. Pinned in Task 5: `applyMigrations names the failing file`.

---

### Task 1: Lint passes, and CI runs it

`pnpm lint` fails today with 248 errors. 240 of them are in the vendored, minified `docs/site/vendor/*.js`. The other 8 are real:
- `scripts/cli.ts:52` (`@next/next/no-assign-module-variable`);
- `src/app/global-error.tsx:82` (`no-html-link-for-pages`);
- `src/frontend/modules/dashboard/components/shell/dashboard-shell.tsx:45` and `:52` (`react-hooks/set-state-in-effect`);
- `src/frontend/modules/onboarding/ai/orchestrator/connection-panel.tsx:186` (`react/no-unescaped-entities`);
- `src/frontend/modules/onboarding/questions/orchestrator/use-onboarding.ts:92` (`set-state-in-effect`);
- `src/frontend/modules/referrals/components/referral-panel.tsx:35` (`set-state-in-effect`).

Warnings don't fail lint and stay out of scope.

**Files:**
- Modify: `eslint.config.mjs`: add `"docs/site/vendor/**"` to `globalIgnores`.
- Modify: the 6 source files above.
- Modify: `.github/workflows/ci.yml`: a `Lint` step (`pnpm run lint`) after install, before build.

- [ ] **Step 1:** Run `pnpm lint`. Expected: `✖ … (248 errors, …)`, exit 1.
- [ ] **Step 2:** Add the vendor ignore. Run `pnpm lint`. Expected: 8 errors, the list above.
- [ ] **Step 3: Fix each error without changing what the user sees.**
  - `cli.ts`: rename the `module` variable.
  - `connection-panel.tsx`: write `&apos;`.
  - `global-error.tsx`: keep the plain `<a>`. `global-error` replaces the root layout, so a full page load is intended. Add `// eslint-disable-next-line @next/next/no-html-link-for-pages` with that reason.
  - The `set-state-in-effect` cases read browser-only state (localStorage, `navigator.share`, a saved route) after hydration. Move each read to `useSyncExternalStore` with a server snapshot that matches today's first render. If a case truly needs the effect, keep it with a one-line `eslint-disable-next-line` that gives the reason. Record which one you chose in the ledger.
- [ ] **Step 4:** Run `pnpm lint`. Expected: `0 errors`, exit 0. Then run `pnpm test`. Expected: 456 pass, 0 fail. Then run `pnpm build`. Expected: success. Use the CI placeholder env: `BACKEND_BASE_URL=https://placeholder.example.com NEXT_PUBLIC_BASE_URL=https://placeholder.example.com`.
- [ ] **Step 5:** Add the CI lint step.
- [ ] **Commit point:** `chore(lint): make lint pass and run it in CI`

### Task 2: The runner, the module hooks, and the unit tests moved

**Files:**
- Create: `tests/support/run.mjs`, `tests/support/hooks.mjs`, `tests/support/stubs/next-cache.ts`, `tests/support/stubs/next-headers.ts`
- Create: `tests/unit/support/run.test.ts`, `tests/unit/support/hooks.test.ts`, `tests/unit/support/fixtures/uses-next.ts`
- Move (`git mv`): the 36 `src/**/*.test.ts` to `tests/unit/<backend|frontend|shared>/…`, mirroring their path under `src/backend/modules/`, `src/frontend/modules/` or `src/shared/`. For example, `src/frontend/modules/job-collection/lib/plans.test.ts` goes to `tests/unit/frontend/job-collection/lib/plans.test.ts`. Also move:
  - `src/frontend/modules/ai-tools/interview-prep/lib/test-storage.ts`, a helper only the tests use, next to its tests;
  - `src/frontend/modules/job-collection/config/actors/__fixtures__/`, next to `catalogue.test.ts`, after `grep -r __fixtures__ src` shows only that test uses it.
- Modify: `package.json` scripts, `.vscode/launch.json` (the test config's `runtimeArgs`).

**Interfaces:**
- Produces, `run.mjs`:
  - `findTestFiles(dir: string, suffix = ".test.ts"): string[]`, recursive and sorted;
  - `testEnv(level: "unit" | "architecture" | "integration", base: NodeJS.ProcessEnv): NodeJS.ProcessEnv`;
  - CLI `node tests/support/run.mjs <level…>`, where a level is `unit`, `architecture` or `integration`. It runs `node --import tsx --import ./tests/support/hooks.mjs --test <files>` once per level, with `testEnv(level, process.env)`, and exits non-zero if any run fails. `main()` runs only when the file is the entry script.
- Produces, the hooks: in any process started with the two `--import`s,
  - `import "server-only"` loads the package's `empty.js`;
  - `next/cache` resolves to `tests/support/stubs/next-cache.ts`, which exports `revalidatePath(path, type?)`, `revalidateTag(tag)`, `revalidations(): Array<{ path?: string; tag?: string; type?: string }>` and `resetRevalidations()`;
  - `next/headers` resolves to `tests/support/stubs/next-headers.ts`, which exports `cookies(): Promise<{ get(name): { name; value } | undefined; set(name, value): void; delete(name): void }>` over one in-memory jar, `setCookie(name, value)`, `clearCookies()`, and `headers(): Promise<Headers>` (empty).
  - The redirect must work for ESM `import` **and** CommonJS `require`. tsx loads `.ts` files in this package (no `"type": "module"`) as CommonJS on Node 20, and `module.register` doesn't see `require` there. So `hooks.mjs` calls `register()` for ESM and also wraps `Module._resolveFilename` for CommonJS.
- Produces, `testEnv`: for every level it deletes `SUPABASE_DB_URL`, `SUPABASE_DB_CA_CERT`, `SUPABASE_DB_CA_CERT_PEM` and every `RATE_LIMIT_*` key, and sets `NODE_ENV=test`. For `integration` it also sets `AUTH_ENABLED=false`, `ENCRYPTION_SECRET` (64 hex `a`s), and `TEST_DATABASE_URL` (the default from Global Constraints) when it's unset.

- [ ] **Step 1: Count the baseline.** Run `pnpm test 2>&1 | tail -8`. Expected: `# tests 456`, `# fail 0`. Write the number in the ledger.
- [ ] **Step 2: Write the failing tests.**
  - `tests/unit/support/run.test.ts`:
    - `findTestFiles finds nested files`: in a temp dir with `a/b/x.test.ts`, `y.test.ts` and `z.ts`, it returns exactly the two test files, sorted.
    - `testEnv strips SUPABASE_DB_URL`: given `{ SUPABASE_DB_URL: "postgres://real", RATE_LIMIT_FEEDBACK: "off", PATH: "p" }` at `"integration"`, the result has no `SUPABASE_DB_URL` and no `RATE_LIMIT_FEEDBACK`, keeps `PATH`, and has `AUTH_ENABLED === "false"`.
  - `tests/unit/support/hooks.test.ts`:
    - `a server-only module loads`: dynamic-importing `fixtures/uses-next.ts`, which does `import "server-only"` and calls `revalidatePath("/dashboard", "layout")`, doesn't throw.
    - `revalidations are recorded`: after that, `revalidations()` deep-equals `[{ path: "/dashboard", type: "layout" }]`.
    - `the cookie jar round-trips`: `setCookie("jobak_ref", "abc")`, then `(await cookies()).get("jobak_ref")?.value === "abc"`; after `delete`, it is `undefined`.
- [ ] **Step 3:** Run `node --import tsx --test tests/unit/support/run.test.ts tests/unit/support/hooks.test.ts`. Expected: FAIL, because the modules don't exist yet.
- [ ] **Step 4:** Implement `run.mjs`, `hooks.mjs` and the two stubs.
- [ ] **Step 5:** Run `node --import tsx --import ./tests/support/hooks.mjs --test tests/unit/support/*.test.ts`. Expected: 5 pass.
- [ ] **Step 6: Move the 36 files** with `git mv`.
  - Rewrite each import of source code to its `@/…` alias.
  - Keep relative imports between test files, such as `./test-storage`.
  - `catalogue.test.ts` keeps `join(__dirname, "__fixtures__")`, since the folder moves with it.
- [ ] **Step 7: Scripts.**
  - `"test": "node tests/support/run.mjs unit architecture"`
  - `"test:unit": "node tests/support/run.mjs unit"`
  - `"test:architecture": "node tests/support/run.mjs architecture"`

  Until Task 8, `run.mjs` treats a level with no folder or no files as 0 tests, not a failure.
- [ ] **Step 8:** In `.vscode/launch.json`, set the "Tests: debug the current test file" config's `runtimeArgs` to `["--import", "tsx", "--import", "./tests/support/hooks.mjs", "--test"]`, with `env: { "NODE_ENV": "test", "AUTH_ENABLED": "false" }`.
- [ ] **Step 9:** Run `pnpm test 2>&1 | tail -8`. Expected: `# tests 461` (456 + 5), `# fail 0`. Run `find src -name "*.test.ts" | wc -l`. Expected: `0`. Run `pnpm lint`. Expected: 0 errors.
- [ ] **Commit point:** `test: move unit tests to tests/unit and add the Node 20 runner`

### Task 3: `DATABASE_URL`, with `SUPABASE_DB_URL` as the fallback

**Files:**
- Create: `src/backend/shared/database/database-url.ts`, with no `server-only` import, so the migrator can use it too.
- Modify: `src/backend/shared/database/connection.ts`: `connectionString()` returns `resolveDatabaseUrl(process.env)`.
- Test: `tests/unit/backend/shared/database/database-url.test.ts`

**Interfaces:**
- Produces: `resolveDatabaseUrl(env: Record<string, string | undefined>): string`. It throws `Error` with messages that name the variables.

- [ ] **Step 1: Write the failing tests.**
  - `uses DATABASE_URL`;
  - `falls back to SUPABASE_DB_URL`;
  - `the same URL in both is fine`;
  - `different URLs in both refuse`: the message contains both `DATABASE_URL` and `SUPABASE_DB_URL`, and neither URL's password;
  - `neither set names both`;
  - `a value that isn't postgres:// or postgresql:// is refused`: the message shows at most the first 12 characters, as today.
- [ ] **Step 2:** Run `node tests/support/run.mjs unit`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement it, and use it in `connection.ts`. Keep the existing messages' guidance on where to find the Supabase string.
- [ ] **Step 4:** Run `pnpm test`. Expected: all pass, 6 more than Task 2.
- [ ] **Commit point:** `feat(db): read DATABASE_URL, falling back to SUPABASE_DB_URL`

### Task 4: `db/postgres/` and the runner's `postgres` target

**Files:**
- Create: `db/postgres/000_supabase_compat.sql`, `db/postgres/README.md`
- Modify: `scripts/db/migration.ts`
- Test: `tests/unit/scripts/migration-plan.test.ts`

**Interfaces:**
- Produces, in `scripts/db/migration.ts`:
  - `type TargetKey = "supabase" | "postgres"`;
  - `migrationFiles(target: TargetKey): { untracked: string[]; tracked: string[] }`, with paths relative to `db/`;
  - `applyMigrations(target: TargetKey, connectionString: string, options?: { dryRun?: boolean; log?: (line: string) => void }): Promise<{ applied: string[]; pending: string[] }>`.
  - `TARGETS` gains `{ key: "postgres", label: "Postgres (self-hosted)", dirs: ["postgres", "supabase"], envVar: "DATABASE_URL" }`. The `supabase` row becomes `dirs: ["supabase"]`.
  - `main()` runs only when the file is the entry script. For `postgres` it reads the URL with `resolveDatabaseUrl` (Task 3).
- The order is a decision, not left open:
  - `untracked` is every `000_*.sql` in `dirs` order (`postgres/000_supabase_compat.sql`, then `supabase/000_migrations_table.sql`, `supabase/000_seed_migrations_table.sql`); these run every time, as today;
  - `tracked` is every other file in `dirs` order, sorted within each dir.
  - A tracked file is recorded under its **basename** (`001_initial_schema.sql`), the same as on Supabase, so both databases have the same history.
- The compat file's contents are fixed by the spec:
  - first, a `DO` block that raises `'000_supabase_compat.sql is for plain Postgres; this looks like Supabase (role supabase_admin exists)'` if `pg_roles` has `supabase_admin`;
  - roles `anon`, `authenticated` and `service_role` with `NOLOGIN`, each created in a `DO … EXCEPTION WHEN duplicate_object THEN NULL` block;
  - `CREATE SCHEMA IF NOT EXISTS auth`, then `auth.users (id uuid PRIMARY KEY)` (`IF NOT EXISTS`);
  - `CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid`, returning `nullif(current_setting('request.jwt.claim.sub', true), '')::uuid`;
  - `CREATE SCHEMA IF NOT EXISTS extensions`.
- `db/postgres/README.md` covers:
  - what the compat file is for;
  - how to run it: `pnpm db:migrate postgres`, with `DATABASE_URL`;
  - the privilege requirement: superuser, or `CREATEROLE` plus database owner;
  - that `sslmode=disable` is needed for a container host;
  - the new-migration rule.

- [ ] **Step 1: Write the failing tests.**
  - `postgres runs the compat file first`: `migrationFiles("postgres").untracked[0] === "postgres/000_supabase_compat.sql"`.
  - `postgres tracks the supabase history`: `tracked[0] === "supabase/001_initial_schema.sql"`, and `tracked` equals `migrationFiles("supabase").tracked`.
  - `supabase never runs the compat file`: no entry of `migrationFiles("supabase").untracked` starts with `postgres/`.
  - `importing the module doesn't run the CLI`: importing it prints nothing and doesn't exit.
- [ ] **Step 2:** Run `node tests/support/run.mjs unit`. Expected: FAIL.
- [ ] **Step 3:** Implement it. The existing interactive picker, `--dry-run` and messages keep working for `supabase`.
- [ ] **Step 4:** Run `pnpm test`. Expected: all pass. Run `pnpm db:migrate supabase --dry-run` **only if** the developer's `.env.local` already points at a database they use for this. Otherwise skip it and note that in the ledger. Never print the URL.
- [ ] **Commit point:** `feat(db): add plain Postgres compat file and postgres migration target`

### Task 5: The test database, compose, and the migration integration tests

Check `docker version` first (Global Constraints).

**Files:**
- Create: `compose.yaml`: service `postgres-test`, image `postgres:17`, ports `54329:5432`, env `POSTGRES_USER=jobak`, `POSTGRES_PASSWORD=jobak`, `POSTGRES_DB=jobak_test`, a `pg_isready` healthcheck, and data on `tmpfs`.
- Create: `tests/support/database.ts`, `tests/support/prepare.ts`
- Create: `tests/unit/support/database-safety.test.ts`, `tests/integration/database/migrations.test.ts`
- Modify: `package.json`:
  - `"db:test:up": "docker compose up -d --wait postgres-test"`
  - `"db:test:down": "docker compose down"`
  - `"test:integration": "node tests/support/run.mjs integration"`
- Modify: `run.mjs`. For `integration`, before running files it:
  1. checks the server is reachable (5 s timeout);
  2. on failure, prints exactly `Test database not reachable at <host>:<port>. Start it with: pnpm db:test:up (needs Docker Desktop).` and exits 1;
  3. runs `prepare.ts template` with the hooks.

**Interfaces:**
- Produces, `database.ts`:
  - `TEMPLATE_DB = "jobak_template_test"`;
  - `assertTestDatabaseUrl(url: string): void`: throws unless the database name (from `new URL(url).pathname`) ends in `_test`, naming the variable it came from;
  - `serverUrl(dbName: string): string`: `TEST_DATABASE_URL` (the Global Constraints default when unset, so a single file run from the debugger works) with the database replaced;
  - `buildTemplate(): Promise<void>`: drops and recreates `jobak_template_test`, then `applyMigrations("postgres", serverUrl(TEMPLATE_DB))`;
  - `useTestDatabase(): void`: registers node:test `before` and `after` hooks.
    - `before`: build the template if it doesn't exist; create `jobak_<8 random hex>_test` `TEMPLATE jobak_template_test`; set `process.env.DATABASE_URL` to it; delete `SUPABASE_DB_URL`; call `assertTestDatabaseUrl(process.env.DATABASE_URL)`.
    - `after`: `await getPool().end()`; then `DROP DATABASE … WITH (FORCE)`.
  - `testPool(): Pool`: `getPool()` from `@/backend/shared/database`, after the assertion.
- Produces, `prepare.ts` CLI:
  - `prepare.ts template` runs `buildTemplate()`;
  - `prepare.ts e2e` runs `buildTemplate()`, then recreates `jobak_e2e_test` from the template.

- [ ] **Step 1: Write the failing tests.**
  - `tests/unit/support/database-safety.test.ts` (no database):
    - `refuses a DATABASE_URL whose database doesn't end in _test`, for `…/postgres` and `…/jobak`;
    - `accepts …/jobak_ab12cd34_test`;
    - `serverUrl keeps credentials and sslmode`.
  - `tests/integration/database/migrations.test.ts`, using `useTestDatabase()`:
    - `every migration is recorded`: `_migrations` plus `_seed_migrations` row counts equal `migrationFiles("postgres").tracked.length`;
    - `re-applying is a no-op`: `applyMigrations("postgres", url)` returns `applied: []`;
    - `the compat file refuses Supabase`: inside `BEGIN`, `CREATE ROLE supabase_admin`, then running the compat file's SQL rejects with a message containing `looks like Supabase`; then `ROLLBACK`;
    - `applyMigrations names the failing file`: a temp copy of the db folder with an extra `999_bad.sql` (`SELECT * FROM no_such_table`) rejects with a message containing `999_bad.sql`. Add a `dbRoot?: string` option to `applyMigrations` for this, defaulting to `<cwd>/db`.
  - `unreachable server fails fast with the db:test:up hint`: in `run.test.ts`, spawn `node tests/support/run.mjs integration` with `TEST_DATABASE_URL=postgres://x:x@127.0.0.1:1/none_test`. It exits 1 within 10 s, and stderr contains `pnpm db:test:up`.
- [ ] **Step 2:** Run `pnpm test`. Expected: the new unit tests fail. Run `pnpm db:test:up && pnpm test:integration`. Expected: FAIL.
- [ ] **Step 3:** Implement `compose.yaml`, `database.ts`, `prepare.ts` and the `run.mjs` integration path.
- [ ] **Step 4:** Run `pnpm test:integration`. Expected: 4 pass; the template builds with every file from `001` to `025`. If a migration fails on plain Postgres, fix it in the compat file, or guard it as `022` does, and ledger which. Run `pnpm test`. Expected: all pass. Run `docker compose stop postgres-test && pnpm test:integration`. Expected: the one hint line, exit 1. Then run `pnpm db:test:up` again.
- [ ] **Commit point:** `test: test Postgres in Docker, template database, migration tests`

### Task 6: Integration tests: account modules

Each file starts with `useTestDatabase()` and calls the route exports, `GET(new Request(url, init), { params: Promise.resolve({...}) })`, then asserts on `response.status` and `await response.json()`. Error bodies are `{ error, code }`, with `code` from `src/shared/errors/error-codes.ts`. For the isolation tests:
- add a test helper `createUser(pool, externalId): Promise<string>` in `tests/support/users.ts`, which inserts into `users` the way the auth module's repository does, and returns the id;
- call `get<Module>Module()` use cases with two such ids.

**Files:** `tests/support/users.ts`, `tests/integration/<module>/*.test.ts` for the modules below.

| Module | Tests (name: what it asserts) |
|---|---|
| `auth` | `GET /me answers the local owner`: 200 and the account-status contract shape. `the owner is created once`: two calls, then `SELECT count(*) FROM users` is 1. |
| `preferences` | `PUT then GET round-trips` (a valid body built from the contract's types). `PUT revalidates the dashboard`: `revalidations()` contains `{ path: "/dashboard", type: "layout" }`. `a bad location shape is 400 validation`. `POST /onboarding completes onboarding` (then `GET /me` reports it). `isolation`: user B's `get` doesn't return A's saved preferences. |
| `applicant` | `PUT name, POST cv, GET applicant shows both`. `DELETE cv removes it`. `an empty name is 400 validation`. `isolation`: B can't delete A's CV id, the expected not-found or no-op as the use case defines it, and A's CV survives. |
| `integrations` | `GET /ai-settings answers defaults`. `PUT /ai-settings sets a listed model`. `an unlisted model is 400 validation`. `DELETE /ai-settings/key/[provider] removes a saved key`. **Security:** `a saved key never comes back`: save a key directly through the module's settings repository, as `PUT /ai-settings/key` does after verifying it, with the plaintext `sk-test-NEVER-RETURN-123`. Then call every `GET`/`PUT`/`DELETE` AI-settings route above; no response body contains `sk-test-NEVER-RETURN-123` or the stored ciphertext. `PUT /ai-settings/key` itself (which calls the provider) is out. |
| `referrals` | `GET /referrals gives the owner a code`. `POST /referrals/claim is 404 not-found with auth off`: the route's own rule. |

- [ ] **Step 1:** Write the tests for one module. Run `pnpm test:integration`. Expected: the new ones pass, or fail only for a reason you can name. There's no feature to build here: these tests pin today's behaviour, so the step is "write, run, read every failure".
- [ ] **Step 2:** For any failure, decide: a test mistake (fix the test), or a real bug. For a real bug, **don't fix it here**: ledger it as `Finding:` with the route and the response, mark the test `{ todo: "<finding>" }`, and report it in the final message.
- [ ] **Step 3:** Repeat for each module in the table. Run `pnpm test:integration`. Expected: all pass, except `todo`s.
- [ ] **Commit point:** `test(integration): account modules`

### Task 7: Integration tests: public and job modules

Same pattern as Task 6. Seed rows a test needs (jobs, job-board entries, talent cards) with plain SQL in the test, using the column names from the migrations.

| Module | Tests |
|---|---|
| `feedback` | `POST valid feedback answers a receipt`. `an empty message is 400 validation`. **Security:** `the 4th post in a minute is 429 rate-limited`: 3 posts are 200 (policy `feedback`: 3 per 60 s), the 4th is 429 with `code === "rate-limited"`. |
| `job-catalogue` | `GET /job-fields lists fields from the seed`. `GET /job-titles?q=engineer finds seeded titles` (from `023`). `a missing q is 400 validation`, or whatever the query schema defines. |
| `job-search` | `GET /jobs is empty for a new owner`. `PUT /jobs/[jobId]/bookmark bookmarks a seeded job`, and a second read shows it. `a non-uuid jobId is 400 validation`. |
| `job-board` | `GET /job-board lists a seeded public job`. `GET /job-board/[slug] answers it`. `an unknown slug is 404 not-found`. |
| `talent` | `GET /talent lists only published cards`: one published card and one unpublished are seeded, and only the first is listed. |

- [ ] **Steps 1–3:** As in Task 6.
- [ ] **Commit point:** `test(integration): public and job modules`

### Task 8: Architecture tests

**Files:**
- Create: `tests/architecture/lib/source.ts`:
  - `type Source = { path: string; text: string }`, with `path` repo-relative and `/`-separated;
  - `listSources(root: string, filter: (path: string) => boolean): Source[]`;
  - `parse(source: Source): ts.SourceFile`;
  - `type Violation = { file: string; line: number; message: string }`;
  - `report(rule: string, guide: string, violations: Violation[], exceptions: Exception[]): string[]`, which drops excepted files and formats `"<rule>: <file>:<line> <message> (see <guide>)"`;
  - `type Exception = { file: string; reason: string }`.
- Create: `tests/architecture/rules/<rule>.ts`, one per rule, each exporting `check<Rule>(sources: Source[]): Violation[]`.
- Create: `tests/architecture/<rule>.test.ts`, one per rule, each with two tests:
  - `catches a broken fixture`: inline `Source`s that break the rule, giving the expected violation count. Put at least one fixture path in a new route group such as `src/app/api/v1/(billing)/x/route.ts`;
  - `the codebase follows it`: `report(…)` over the real files deep-equals `[]`.
- Modify: `src/app/api/v1/(account)/me/route.ts`, `…/(integrations)/webhooks/clerk/route.ts` and `…/(jobs)/job-fields/route.ts`: add `auth: "none"`. That's already their default, so behaviour doesn't change.

| Rule file | Checks | Guide | Starting exceptions |
|---|---|---|---|
| `api-routes` | In each `src/app/api/**/route.ts`, every exported `GET`/`POST`/`PUT`/`PATCH`/`DELETE`/`HEAD`/`OPTIONS` is initialized by a `withMiddlewares(…)` call; there's no `try` statement, no `.json()`/`.formData()`/`.text()` call on `request`, and no import from `@clerk/` | `docs/technical/backend/api.md` | `src/app/api/[[...slug]]/route.ts`: the catch-all 404, which answers before any middleware is relevant |
| `route-auth` | Each `withMiddlewares` options object has an `auth` property. Unless `auth` is `"required"`, the file must be on the test's `PUBLIC_ROUTES` list, each entry with a reason | `docs/technical/backend/api.md` | `PUBLIC_ROUTES`: `feedback` (optional: anyone may send), `referrals/claim` (optional: reads the cookie first), `job-board`, `job-board/[slug]`, `talent` (public pages), `job-fields` ("the same catalogue for everyone", from its doc comment), `me` (does its own lookup and answers 401), `webhooks/clerk` (Clerk calls it; the signature is checked) |
| `validation` | In each non-test `src/backend/modules/**/validation/*.ts`, exactly one exported `const` is initialized by a `z.` expression. Each identifier passed as `body:` in a route is declared in a file containing `satisfies z.ZodType<`. A route in a folder with a `[segment]` passes `params:` | `docs/technical/backend/api.md` | Whatever the first run finds: today `ai-tools/skills/validation/skill-params-schema.ts` exports two schemas, and `ai-tools/shared/validation/company-research-schema.ts` needs a look. Each found case becomes either an exception with its reason or a `Finding:` |
| `rate-limits` | A non-test file under `src/backend/` that calls the global `fetch` also calls `enforceRateLimit(` | `docs/technical/backend/rate-limit.md` | `src/backend/modules/integrations/ai/infrastructure/http.ts`: only the provider clients call it, and `base-ai-client.ts` enforces before every call |
| `ai-providers` | Outside `src/backend/modules/integrations/ai/infrastructure/providers/`, no string contains `api.openai.com`, `api.anthropic.com`, `generativelanguage.googleapis.com` or `api.groq.com`; there's no import of `openai`, `@anthropic-ai/*`, `@google/genai`, `@google/generative-ai` or `groq-sdk`; and `decryptSecret` is referenced only in `src/backend/shared/crypto/**` and `src/backend/modules/integrations/composition.ts` | `docs/technical/backend/ai-providers.md` | none |
| `data-fetching` | In `src/frontend/**` and `src/app/**` (not `src/app/api/**`), no reference to the global `fetch` as a value. Property names like LiveKit's `TokenSource….fetch(` don't count. Allowed files: `src/frontend/shared/api/client-fetch.ts`, `server-fetch.ts`, `modules/job-collection/lib/apify-client.ts`, `modules/ai-tools/shared/lib/steel-client.ts` | `docs/technical/frontend/data-fetching.md` | `src/frontend/modules/referrals/components/referral-claim.tsx`: **a finding, reported to the developer**. It's a fire-and-forget `fetch("/api/v1/referrals/claim")` outside `clientFetch`, and stays excepted until they decide |
| `module-shape` | Each `src/frontend/modules/*/` has `index.ts`. Each `src/frontend/modules/*/server.ts`'s first statement is `import "server-only"`. No file under `src/backend/modules/**/domain/` imports a path containing `/infrastructure/` | `docs/technical/frontend/architecture.md` | none |

The rules read only the files under `src/`, never `node_modules`, `.next` or `tests`.

- [ ] **Step 1:** For one rule, write both tests. Run `pnpm test:architecture`. Expected: FAIL, since the rule module doesn't exist.
- [ ] **Step 2:** Implement the rule. Run it. Expected: the fixture test passes, and the codebase test passes or lists today's violations.
- [ ] **Step 3:** For each violation, add an exception with its reason, or a `Finding:` in the ledger plus an exception reading `"finding, reported <date>: <one line>"`. Don't change app code to satisfy a rule, except the three `auth: "none"` additions.
- [ ] **Step 4:** Repeat Steps 1–3 for the 7 rules. Run `pnpm test`. Expected: unit plus architecture, all pass. Temporarily delete `withMiddlewares` from a copy of a route in a new `(scratch)` group, and confirm `pnpm test:architecture` names it. Then remove the scratch copy.
- [ ] **Commit point:** `test(architecture): check the AGENTS.md rules`

### Task 9: E2E smoke test

**Files:**
- Modify: `package.json`:
  - devDependency `@playwright/test`, latest 1.x;
  - `"test:e2e": "node --import tsx --import ./tests/support/hooks.mjs tests/support/prepare.ts e2e && playwright test"`;
  - `"test:all": "pnpm test && pnpm test:integration && pnpm test:e2e"`.
- Create: `playwright.config.ts`:
  - `testDir: "tests/e2e"`, Chromium only, `baseURL: "http://localhost:3100"`;
  - `webServer`: `command: "pnpm build && pnpm start -p 3100"`, `url: "http://localhost:3100"`, `timeout: 300_000`, `reuseExistingServer: !process.env.CI`;
  - `webServer.env`: `AUTH_ENABLED=false`, `NODE_ENV=production`, `DATABASE_URL=<TEST_DATABASE_URL with database jobak_e2e_test>`, `ENCRYPTION_SECRET` (64 hex `a`s), `BACKEND_BASE_URL` and `NEXT_PUBLIC_BASE_URL=http://localhost:3100`, and no `SUPABASE_*`. The config calls `assertTestDatabaseUrl` on that URL;
  - `outputDir: "test-results"`. Add `test-results/` and `playwright-report/` to `.gitignore`.
- Create: `tests/e2e/smoke.spec.ts`
- Modify: `.vscode/launch.json`: a "Playwright: debug the smoke test" config running `pnpm exec playwright test --debug`.

`NODE_ENV=production` makes `ssl.ts` demand a CA certificate for any TLS connection. `?sslmode=disable` on the test URL keeps it plain. Check this in Step 3.

- [ ] **Step 1: Write the smoke test** `the owner gets from home to saved preferences`:
  1. open `/`, and expect the page title to contain `Jobak`;
  2. go to `/dashboard`, follow onboarding to the end with the first valid choice at each step, and expect to land on the dashboard;
  3. open the preferences page, change one field, save, and expect the saved confirmation;
  4. reload, and expect the change to be there.

  Use role and label locators, not CSS classes.
- [ ] **Step 2:** Run `pnpm exec playwright install chromium`, then `pnpm test:e2e`. Expected: it builds, starts, and the test runs. Adjust the locators until the flow passes. A failure that's the app's fault becomes a `Finding:`, as in Task 6.
- [ ] **Step 3:** Run `pnpm test:e2e` twice in a row. Expected: both pass; the second starts from a fresh `jobak_e2e_test`.
- [ ] **Commit point:** `test(e2e): smoke journey with Playwright`

### Task 10: CI and the security workflow

**Files:**
- Modify: `.github/workflows/ci.yml`, job `build-test`:
  - `services.postgres`: `postgres:17`, env as in `compose.yaml`, ports `54329:5432`, health options `--health-cmd pg_isready`;
  - job env `TEST_DATABASE_URL: postgres://jobak:jobak@localhost:54329/jobak_test?sslmode=disable`;
  - steps after install: Lint (Task 1), `pnpm run test` (unit + architecture), `pnpm run test:integration`, Build (unchanged, Clerk-mode placeholders), `pnpm exec playwright install --with-deps chromium`, and `pnpm run test:e2e -- tests/e2e/smoke.spec.ts`;
  - delete the commented placeholders and the `TEST_USER_*` lines.
- Create: `.github/workflows/security.yml`:
  - `on`: `pull_request` and `push` to `[staging, main]`, plus `schedule: cron "0 5 * * 1"` and `workflow_dispatch`;
  - `permissions: contents: read`, with per-job additions;
  - job `codeql`: `github/codeql-action/init` with `languages: javascript-typescript`, then `analyze`; needs `security-events: write`;
  - job `secrets`: `gitleaks/gitleaks-action` with `fetch-depth: 0`, failing on a finding; needs `GITHUB_TOKEN` only (the action is free for personal accounts and public repositories; if the repo's owner is an organization and the action asks for `GITLEAKS_LICENSE`, ledger it and tell the developer);
  - job `dependencies`, only on `pull_request`: `actions/dependency-review-action` with `fail-on-severity: high`.
  - Pin each action to its current major version tag.
- `weekly-audit.yml` is unchanged.

- [ ] **Step 1:** Validate both files: `node scripts/check-workflows.mjs` if it checks YAML; otherwise parse them with `node -e` and a YAML parser already in `node_modules` (`js-yaml`). Expected: no errors.
- [ ] **Step 2:** Check every command a CI step runs exists in `package.json`. Run `pnpm test && pnpm test:integration` locally. Expected: all pass.
- [ ] **Step 3:** The workflows only really run on GitHub. Say so in the final message: they're checked after the developer pushes.
- [ ] **Commit point:** `ci: run lint and every test level; add security workflow`

### Task 11: Documentation

**Files:**
- Create: `docs/technical/operations/testing.md`:
  - the four levels and when each runs;
  - the folder map;
  - the scripts table (from the spec);
  - Docker setup (`pnpm db:test:up`);
  - the safety rules;
  - the template database, and that a single-file debug run reuses an existing template (`pnpm test:integration` rebuilds it);
  - the hooks and stubs;
  - how to add a test for a module (one example per level);
  - the architecture rules table, and how to add an exception;
  - the security workflow: what each job checks, and that findings appear in the Security tab.
- Modify:
  - `db/supabase/README.md` "Adding a migration": the new-migration rule, linking `db/postgres/README.md`;
  - `docs/technical/operations/database-migrations.md`: the `postgres` target, and `DATABASE_URL` versus `SUPABASE_DB_URL`, including the refusal when both differ;
  - `AGENTS.md`: a "Tests (project rule)" section in the style of the others. It covers where each kind of test goes; that `pnpm test` must pass before a PR and `pnpm test:integration` when touching `db/` or a backend module; that a new migration must apply on plain Postgres; that the architecture tests check the rules above and an exception needs a reason in the test; and it links `testing.md`;
  - `docs/README.md` and `docs/technical/operations/` index pages, if they list operations docs: add `testing.md`;
  - every other doc that says `pnpm test` runs `src/**/*.test.ts` or that tests sit next to the code (`grep -rn "test.ts\|pnpm test" docs AGENTS.md README.md`).

- [ ] **Step 1:** Write and edit the docs.
- [ ] **Step 2:** Run `node docs/site/tools/build.mjs`. Expected: `links: all relative links and anchors resolve`. Run `pnpm test:docs`. Expected: pass.
- [ ] **Commit point:** `docs: testing guide, plain Postgres, tests rule in AGENTS.md`
