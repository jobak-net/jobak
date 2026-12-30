# MCP server Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An MCP endpoint at `/api/mcp`, inside the Jobak app. It has five tools (job matches, bookmark, preferences, saved CVs), signs people in through Clerk's MCP OAuth, and in local mode treats every call as the local owner.

**Architecture:**
- A new backend module, `src/backend/modules/mcp/`, has one file per tool in `tools/`. Each tool calls an existing module's use case.
- A thin route, `src/app/api/mcp/route.ts`, builds the handler with `mcp-handler`. In Clerk mode it wraps that handler with `clerkInstrumentHandler`.
- The auth module gains `resolveUser(externalId)`, so a Clerk user id from an OAuth token maps to a Jobak user the same way a browser session does.

**Tech Stack:**
- Next.js 16.2 (App Router);
- `mcp-handler@^2` and `@modelcontextprotocol/server@^2.3`;
- `@clerk/mcp-tools@^1.2` (`/next`) with `@clerk/nextjs` 7.9;
- zod 4;
- Node's test runner, through `tests/support/run.mjs`.

**Spec:** `docs/technical/design-records/specs/2026-12-24-mcp-server.md`

## Global Constraints

- **Branch:** `feat/mcp-server`, cut from `chore/debugging-and-tests`, because the `tests/` folder and runner exist only there until PR #13 lands. The PR targets `staging` once that one is merged.
- **Before writing a route,** read the Route Handlers guide in `node_modules/next/dist/docs/` (AGENTS.md: this Next differs from training data).
- **Library names:** use the current names only: `clerkInstrumentHandler`, `clerkInstrumentServer`, `isClerkAuthInfo`, `protectedResourceMetadataHandler`, `metadataCorsHandler` from `@clerk/mcp-tools/next`; `createMcpHandler` from `mcp-handler`. Never `withMcpAuth`, `verifyClerkToken`, `protectedResourceHandlerClerk` or `@modelcontextprotocol/sdk`.
- **Library signatures:** before using an export whose exact signature this plan doesn't pin (the `registerTool` callback's context, the `McpAuthOptions` fields, what `isClerkAuthInfo` checks), read its `.d.ts` in `node_modules`.
- **The caller's identity:** the user id comes from the token, or from the local owner in local mode. It never comes from a tool's input.
- **Secrets:** no response or log contains a token, key or stack trace.
- **Required scopes:** `["profile"]`. Clerk reporting is `false`.
- **Rate limit:** policy `mcp`, 120 calls / 60 s, `by: "user"`.
- **`list_job_matches` `limit`:** integer, 1–50, default 20.
- **Env var:** `MCP_RESOURCE_URL`. It is required only when `AUTH_ENABLED` is on.
- **Commits:** follow the developer's choice for this run. If they said they commit themselves, leave the changes in the working tree and skip the commit steps.

## Review Focus

1. **A `get_saved_cv` id that belongs to another user:** "not found", never the CV (Task 3 test).
2. **A valid token for a Clerk user deleted since it was issued:** unauthorized; the user row is never recreated (Task 1 and Task 2 tests).
3. **An unexpected failure** (the database is down): the tool result says only the shared "service unavailable" message, with no message, path or stack (Task 2 test).
4. **A brand-new user with no preferences:** `list_job_matches` returns an empty list with a note, not an error (Task 3 test).
5. **`MCP_RESOURCE_URL` missing in Clerk mode:** the error names the variable. In local mode it isn't needed (Task 2 test; Task 3's integration tests run without it).

---

### Task 1: `resolveUser` in the auth module

**Files:**
- Create: `src/backend/modules/auth/application/use-cases/resolve-user.use-case.ts`
- Modify:
  - `src/backend/modules/auth/application/use-cases/get-current-user.use-case.ts`
  - `src/backend/modules/auth/application/use-cases/index.ts`
  - `src/backend/modules/auth/composition.ts` (`AuthModule`, `build`, `VERSION` → 3)
- Test: `tests/unit/backend/auth/resolve-user.test.ts`

**Interfaces:**
- Produces: `class ResolveUserUseCase { constructor(identity: IdentityProvider, users: UserRepository); execute(externalId: string): Promise<PublicUser | null> }`. It holds the body of today's `GetCurrentUserUseCase.execute` after the id is read.
- Produces: `AuthModule.resolveUser: ResolveUserUseCase`. `GetCurrentUserUseCase` takes `(identity, resolveUser)` and returns `null` when `currentExternalId()` is null, otherwise `resolveUser.execute(id)`.

- [ ] **Step 1: Write the failing tests.** Use in-memory fakes of `IdentityProvider` and `UserRepository`:
  - `"an existing user is returned without asking the provider"`: `loadIdentity` is never called; the result is the row's `PublicUser`.
  - `"first sight creates the row from the provider's identity"`: `upsert` is called once with what `loadIdentity` returned.
  - `"an id the provider no longer knows is null and creates nothing"`: `loadIdentity` → null; the result is `null`; `upsert` is not called.
  - `"getCurrentUser is null when nobody is signed in"`: `currentExternalId` → null; `resolveUser` is not called.
- [ ] **Step 2: Run** `node tests/support/run.mjs unit`. Expected: FAIL, `resolve-user.use-case` not found.
- [ ] **Step 3: Implement** `ResolveUserUseCase`, and refactor `GetCurrentUserUseCase` onto it. Wire both in `build()`, and bump `VERSION` to 3.
- [ ] **Step 4: Run** `pnpm test && pnpm exec tsc --noEmit`. Expected: all pass. Also run `pnpm test:integration` (auth is on every route). Expected: 42/42.
- [ ] **Step 5: Commit** `refactor(auth): resolveUser(externalId), shared by sessions and MCP tokens`.

### Task 2: MCP foundations (dependencies, auth options, caller, tool runner, rate limit)

**Files:**
- Modify:
  - `package.json` (run `pnpm add -w mcp-handler@^2 @modelcontextprotocol/server@^2.3 @clerk/mcp-tools@^1.2`; add `@opentelemetry/api` only if pnpm reports it as a missing required peer);
  - `src/backend/shared/rate-limit/policies.ts` (the `mcp` policy, with a comment).
- Create:
  - `src/shared/mcp/mcp-auth.ts`
  - `src/backend/modules/mcp/lib/caller.ts`
  - `src/backend/modules/mcp/lib/run-tool.ts`
  - `src/backend/modules/mcp/tools/tool.ts`
- Test:
  - `tests/unit/shared/mcp/mcp-auth.test.ts`
  - `tests/unit/backend/mcp/caller.test.ts`
  - `tests/unit/backend/mcp/run-tool.test.ts`

**Interfaces:**
- Produces, in `src/shared/mcp/mcp-auth.ts`:
  - `MCP_REQUIRED_SCOPES = ["profile"] as const`;
  - `getMcpResourceUrl(): string`, which throws `Error` with a message naming `MCP_RESOURCE_URL` when it is unset or blank;
  - `getMcpAuthOptions()`: `{ resourceUrl, requiredScopes: [...MCP_REQUIRED_SCOPES] }`, typed `satisfies McpAuthOptions`, plus `reporting: false` wherever the installed types accept it (on these options or on `clerkInstrumentHandler`'s).
- Produces, in `lib/caller.ts`:
  - `interface CallerDeps { authEnabled: boolean; currentUser(): Promise<PublicUser | null>; resolveUser(externalId: string): Promise<PublicUser | null> }`;
  - `resolveCaller(authInfo: unknown, deps: CallerDeps): Promise<PublicUser>`, which throws `UnauthorizedError`;
  - `defaultCallerDeps(): CallerDeps`, built from `getAuthModule()` and `isAuthEnabled()`.
- Produces, in `tools/tool.ts`: `interface JobakTool<S extends z.ZodRawShape> { name: string; title: string; description: string; input: S; readOnly: boolean; run(user: PublicUser, args: z.infer<z.ZodObject<S>>): Promise<unknown> }`, plus `defineTool<S>(tool: JobakTool<S>): JobakTool<S>` for inference.
- Produces, in `lib/run-tool.ts`:
  - `interface RunDeps { caller: CallerDeps; enforce(policy: "mcp", key: string): Promise<unknown> }`;
  - `runTool(tool, args, authInfo: unknown, deps: RunDeps): Promise<CallToolResult>`.
  - Order: `resolveCaller` → `enforce("mcp", user.id)` → `tool.run` → success; any throw → error result.
  - Success: `{ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] }`.
  - A `BaseError`: `{ isError: true, content: [{ type: "text", text: error.userMessage }] }`.
  - Anything else: `console.error(\`[mcp] ${tool.name} failed\`, error)` and the text `ERROR_MESSAGES["service-unavailable"]`.

- [ ] **Step 1: Write the failing tests.**
  - `mcp-auth.test.ts`:
    - `"names the variable when MCP_RESOURCE_URL is missing"`: `assert.throws(getMcpResourceUrl, /MCP_RESOURCE_URL/)` with the variable deleted, and again with it set to `"  "`;
    - `"asks for the profile scope and turns reporting off"`: `requiredScopes` deep-equals `["profile"]` and reporting is `false`.
  - `caller.test.ts`:
    - `"local mode is the current user and ignores the token"`;
    - `"Clerk mode without auth info is unauthorized"`;
    - `"Clerk mode resolves the token's user id"`: `resolveUser` is called with `"user_123"` (build the auth info the way `isClerkAuthInfo` expects; read its source);
    - `"a token for a user Clerk no longer knows is unauthorized"`: `resolveUser` → null, so `UnauthorizedError`.
  - `run-tool.test.ts`, with fake deps:
    - `"a result is returned as JSON text"`;
    - `"a Jobak error becomes a tool error with the shared message"`: `NotFoundError`, so `isError` and `ERROR_MESSAGES["not-found"]` (use the actual code `NotFoundError` carries);
    - `"an unexpected error says nothing about why"`: `new Error("password=secret at /srv/db.ts")`, so the text equals `ERROR_MESSAGES["service-unavailable"]` and contains neither `"secret"` nor `"/srv"`;
    - `"over the rate limit, the tool does not run"`: `enforce` throws `TooManyRequestsError`, so `isError` and `run` is never called;
    - `"the rate limit counts the caller, not the input"`: `enforce` is called with `("mcp", user.id)`.
- [ ] **Step 2: Run** `node tests/support/run.mjs unit`. Expected: FAIL, modules not found.
- [ ] **Step 3: Install the dependencies** and add the policy: `mcp: { limit: 120, windowSeconds: 60, by: "user" }`, commented "an AI assistant's tool calls, per user: bounds a runaway loop, not a person".
- [ ] **Step 4: Implement** the four files to the interfaces above.
- [ ] **Step 5: Run** `pnpm test && pnpm exec tsc --noEmit && pnpm lint`. Expected: all pass, 0 lint errors.
- [ ] **Step 6: Commit** `feat(mcp): caller resolution, tool runner, auth options and rate limit`.

### Task 3: The five tools, the endpoint and the metadata route

**Files:**
- Create:
  - `src/backend/modules/mcp/tools/list-job-matches.tool.ts`
  - `src/backend/modules/mcp/tools/bookmark-job.tool.ts`
  - `src/backend/modules/mcp/tools/get-job-preferences.tool.ts`
  - `src/backend/modules/mcp/tools/list-saved-cvs.tool.ts`
  - `src/backend/modules/mcp/tools/get-saved-cv.tool.ts`
  - `src/backend/modules/mcp/tools/index.ts`
  - `src/backend/modules/mcp/server.ts`
  - `src/backend/modules/mcp/index.ts`
  - `src/app/api/mcp/route.ts`
  - `src/app/.well-known/oauth-protected-resource/api/mcp/route.ts`
  - `tests/support/mcp.ts`
- Modify: `tests/architecture/api-routes.test.ts` and `tests/architecture/route-auth.test.ts` (one exception each, for `src/app/api/mcp/route.ts`, reason "the MCP endpoint: mcp-handler and Clerk's clerkInstrumentHandler do validation, errors and auth; each tool runs through runTool"). Add a method key only if the rule needs one. The run in Step 2 shows which rules fire.
- Test: `tests/integration/mcp/mcp.test.ts`

**Interfaces:**
- Consumes:
  - `runTool`, `defaultCallerDeps`, `JobakTool` / `defineTool` from Task 2;
  - `enforceRateLimit` from `@/backend/shared/rate-limit`;
  - the use cases `getJobSearchModule().listUserJobs` / `.setBookmark`, `getPreferencesModule().get` and `getApplicantModule().get`.
- Produces:
  - `JOBAK_TOOLS` (`tools/index.ts`): an array of the five tools in this order: `list_job_matches`, `bookmark_job`, `get_job_preferences`, `list_saved_cvs`, `get_saved_cv`;
  - `registerJobakTools(server: McpServer, deps?: RunDeps): void` (`server.ts`). It calls `server.registerTool(tool.name, { title, description, inputSchema: tool.input, annotations: { readOnlyHint: tool.readOnly } }, (args, ctx) => runTool(tool, args, <authInfo from ctx>, deps))`. Read the `registerTool` types for where `authInfo` sits on `ctx`: Clerk's guide says `ctx.http?.authInfo`.
  - `index.ts` exports `registerJobakTools` and `JOBAK_TOOLS`.
- The tools:

  | Tool | Input | Output | Notes |
  |---|---|---|---|
  | `list_job_matches` | `limit` (1–50, default 20) | `{ jobs: JobMatch[] }`, plus `note` when the list is empty and `preferences.get` is null | `JobMatch` = `Pick<Job, "id" \| "title" \| "company" \| "location" \| "workplace" \| "type" \| "salary" \| "score" \| "link" \| "postedAt" \| "bookmarked" \| "matchReasons">`, in the use case's order, sliced to `limit`. Note text: "No job preferences yet. Set them in the Jobak app (onboarding) to get matches." |
  | `bookmark_job` | `jobId` (uuid), `bookmarked` (boolean) | `{ bookmarked }` | — |
  | `get_job_preferences` | none | `{ preferences }`, or `{ preferences: null, note }` with the same note | read-only |
  | `list_saved_cvs` | none | `{ name, cvs }`, each CV without `text` | read-only |
  | `get_saved_cv` | `id` (uuid) | the caller's `SavedCv` | `throw new NotFoundError("No saved CV with that id")` when it isn't in their list; read-only |

- **Route** `src/app/api/mcp/route.ts`:
  - `export const dynamic = "force-dynamic"`.
  - Two lazily built handlers, picked per request by `isAuthEnabled()`:
    - local: `createMcpHandler((server) => registerJobakTools(server))`;
    - Clerk: `clerkInstrumentHandler(createMcpHandler((server) => { clerkInstrumentServer(server); registerJobakTools(server); }), getMcpAuthOptions())`.
  - `GET`, `POST` and `DELETE` delegate to the picked handler.
- **Metadata route:**
  - `GET`: 404 when `!isAuthEnabled()`, else `protectedResourceMetadataHandler(getMcpAuthOptions())`;
  - `OPTIONS`: `metadataCorsHandler()`;
  - imports only `@/shared/*` and `@clerk/mcp-tools/next`.
- **`tests/support/mcp.ts`:**
  - `mcpRequest(handler, method: string, params?: object): Promise<{ status: number; result?: any; error?: { code: number; message: string } }>` POSTs a JSON-RPC 2.0 request to `/api/mcp` with `accept: application/json, text/event-stream` and the SDK's latest protocol-version header. It parses either a JSON body or the SSE `data:` line. It sends `initialize` first if the handler requires it.
  - `callTool(handler, name, args): Promise<{ isError: boolean; text: string; data?: any }>`, where `data` is `JSON.parse(text)` when it isn't an error.

- [ ] **Step 1: Write the failing integration tests** (`useTestDatabase()`; local mode is already set by the runner):
  - `"tools/list names the five tools"`: the sorted names deep-equal `["bookmark_job","get_job_preferences","get_saved_cv","list_job_matches","list_saved_cvs"]`, and no input schema has a `userId`, `user_id` or `externalId` property.
  - `"before preferences, list_job_matches is empty with a note"`: `data.jobs` is `[]` and `data.note` matches `/preferences/`; `get_job_preferences` gives `preferences: null`.
  - `"list_job_matches returns matches trimmed and honours limit"`:
    - seed three jobs whose titles match `VALID_PREFERENCES`, then save the preferences through the preferences route;
    - `limit: 2` gives 2 jobs;
    - no job has a `description` key;
    - the default limit returns all 3.
  - `"list_job_matches refuses limit 0 and 51"`: each is refused (a JSON-RPC error or `isError`).
  - `"bookmark_job sticks"`: then `list_job_matches` shows `bookmarked: true` for that id.
  - `"bookmark_job on an unknown job is a tool error"`: `isError`, with the same text the API's 404 gives.
  - `"get_job_preferences returns what was saved"`.
  - `"list_saved_cvs leaves out the text; get_saved_cv returns it"`: save a CV with the body `tests/integration/applicant/applicant.test.ts` uses.
  - `"get_saved_cv with another user's CV id is not found"`: `createUser("user_other")`, then `getApplicantModule().saveCv.execute(otherId, …)`, then `get_saved_cv` with that id gives `isError` and nothing of the CV's text.
- [ ] **Step 2: Run** `pnpm test:integration` (`pnpm db:test:up` first). Expected: the new file FAILs on the missing route.
- [ ] **Step 3: Implement** the tools, `tools/index.ts`, `server.ts`, `index.ts`, both routes and `tests/support/mcp.ts`.
- [ ] **Step 4: Run** `pnpm test:integration`. Expected: all pass (42 + 9).
- [ ] **Step 5: Run** `pnpm test`. Expected: the architecture tests flag `src/app/api/mcp/route.ts`. Add the exception lines described above, then re-run. Expected: all pass. Run `pnpm lint && pnpm exec tsc --noEmit && pnpm build`. Expected: clean, and the build lists `/api/mcp` and `/.well-known/oauth-protected-resource/api/mcp`.
- [ ] **Step 6: Commit** `feat(mcp): job, preference and CV tools at /api/mcp with Clerk OAuth`.

### Task 4: Architecture rule `mcp-tools`

**Files:**
- Create: `tests/architecture/rules/mcp-tools.ts`, `tests/architecture/mcp-tools.test.ts`
- Modify: `docs/technical/operations/testing.md` (a row in the architecture rules table)

**Interfaces:**
- Produces: `checkMcpTools(sources: Source[]): Violation[]`, using `parse`, `walk`, `lineOf` from `../lib/source`. It flags:
  1. a `src/backend/modules/mcp/tools/*.tool.ts` file that `tools/index.ts` doesn't import (by the specifier `./<basename without .ts>`);
  2. a property named `userId`, `user_id` or `externalId` anywhere in a `.tool.ts` file's `input` object;
  3. an import in `src/backend/modules/mcp/**` of `@/backend/modules/<name>/<anything deeper>`.
- The guide constant is `"docs/technical/features/mcp-server.md"`.

- [ ] **Step 1: Write** `"catches a broken fixture"`. The fixture has one unregistered tool file, one tool whose `input` has `userId: z.string()`, and one deep import (`@/backend/modules/job-search/application/list-user-jobs.use-case`). Expected: exactly 3 violations. Also write `"the codebase follows it"`: `report("mcp-tools", GUIDE, checkMcpTools(listSources("src/backend/modules/mcp")), [])` deep-equals `[]`.
- [ ] **Step 2: Run** `node tests/support/run.mjs architecture`. Expected: FAIL, the rule isn't found.
- [ ] **Step 3: Implement** `checkMcpTools`.
- [ ] **Step 4: Run** `pnpm test`. Expected: all pass.
- [ ] **Step 5: Commit** `test(architecture): mcp-tools rule`.

### Task 5: Docs, covering how it works, deploying on Vercel, Clerk setup and connecting clients

**Files:**
- Create: `docs/technical/features/mcp-server.md`, `docs/business/19-ai-assistants.md`
- Modify:
  - `docs/business/README.md` (row 19);
  - `docs/technical/README.md` and `docs/README.md` (links);
  - `docs/technical/backend/rate-limit.md` (the `mcp` policy, if the doc lists policies);
  - `AGENTS.md` (a short "MCP server (project rule)" section).

- [ ] **Step 1: Write `mcp-server.md`** with these sections:
  - **How it works:** a diagram block preceded by `<!-- diagram: mcp-request -->`, showing client → `/api/mcp` → Clerk token check → `runTool` → use case.
  - **The tools:** the table from Task 3.
  - **Deploy on Vercel:**
    1. It ships with the normal deploy; there's no new project.
    2. Set `MCP_RESOURCE_URL=https://jobak.net/api/mcp` for Production.
    3. Previews need their own stable URL if MCP sign-in is tested there, because the token's audience must match exactly.
    4. Redeploy.
    5. Check:
       - `curl https://jobak.net/.well-known/oauth-protected-resource/api/mcp` returns JSON naming the resource;
       - `curl -i -X POST https://jobak.net/api/mcp` returns 401 with a `WWW-Authenticate` header.
  - **Set up Clerk** (the production instance):
    - Agents → MCP servers → Add, with the URL;
    - OAuth applications → Settings: Include Audience on, and Allow public clients to connect on;
    - check with `clerk agents mcp check https://jobak.net/api/mcp`;
    - note that old guides' "enable Dynamic Client Registration" step is replaced by public clients (CIMD).
  - **Connect a client:**
    - Claude.ai / Claude Desktop: Settings → Connectors → Add custom connector → URL → Connect → Jobak sign-in;
    - Claude Code: `claude mcp add --transport http jobak https://jobak.net/api/mcp`, then `/mcp` to sign in;
    - Cursor: `.cursor/mcp.json` with `{"mcpServers":{"jobak":{"url":"https://jobak.net/api/mcp"}}}`;
    - stdio-only clients: `npx -y mcp-remote https://jobak.net/api/mcp`.
  - **Local mode:** `AUTH_ENABLED=false pnpm dev`, then `http://localhost:3000/api/mcp` with no sign-in. Warn that exposing that instance exposes the tools.
  - **Adding a tool:** one `.tool.ts` file, listed in `tools/index.ts`, with an integration test; the `mcp-tools` rule enforces it.
  - **Not in v1, and why:** the AI writing tools, Steel, Apify and interview practice.
- [ ] **Step 2: Write `19-ai-assistants.md`** in the business docs' voice: what a member can ask their assistant to do, how they connect it, and what stays in the app.
- [ ] **Step 3: Write the AGENTS.md section** (≤ 6 lines):
  - tools live in `src/backend/modules/mcp/tools/`, one per file, registered in `tools/index.ts`;
  - a tool calls a module's use case through its entry;
  - the user comes from the token (`runTool`), never from input;
  - full guide: `docs/technical/features/mcp-server.md`.
- [ ] **Step 4: Run** `node docs/site/tools/build.mjs`. Expected: it builds, with no broken links or anchors.
- [ ] **Step 5: Run** the whole suite: `pnpm lint && pnpm test && pnpm test:integration && pnpm build`. Expected: all green.
- [ ] **Step 6: Commit** `docs(mcp): feature guide, Vercel and Clerk setup, business flow 19`.

## After the plan: by hand, once deployed (not an executor step)

The developer deploys, sets the env var and Clerk, runs `clerk agents mcp check`, then connects Claude.ai and calls `list_job_matches` as a real user. That is the only check of Clerk mode with a real token.
