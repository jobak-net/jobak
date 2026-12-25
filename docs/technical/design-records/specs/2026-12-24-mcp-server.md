# MCP server — design

**Status:** proposed, 2026-12-24.

## Why

People already work in an AI assistant: Claude, ChatGPT, Cursor. Jobak's own data is what that assistant can't get anywhere else: the user's ranked job matches, their preferences and their saved CVs. An MCP server is a second way in to the same features, next to the web app. It is not a replacement for the app. The user adds Jobak to their assistant, signs in with their Jobak account once, and can then say "show me my best remote matches and bookmark the top three".

## Goals

- An MCP endpoint at `https://<host>/api/mcp`, inside the Next.js app, deployed with it on Vercel. No second project and no second deployment.
- Sign-in through Clerk's MCP support (OAuth). Each tool runs as the signed-in Jobak user and only ever sees that user's data.
- Local mode (`AUTH_ENABLED=false`) works with no sign-in: every call is the local owner, just like the web app.
- Tools are thin. Each one calls an existing module's use case, the way an API route does.
- A guide covering how to deploy it on Vercel, how to set up Clerk, and how to connect Claude, Cursor and other clients.

## Non-goals (v1)

- The AI writing tools: cover letter, CV review, CV tailoring and HR email. When an assistant calls Jobak, the assistant is already the AI. The right form is "Jobak returns its rules and data, the assistant writes, Jobak checks", and that is its own design. Calling a second AI on the user's key from inside an assistant is not the plan.
- Company research (Steel), job search on other sites (Apify) and interview practice. Their credentials live in the browser by design.
- Writing preferences or saving and deleting CVs. v1 reads these; the only write is bookmarking a job.
- Docker. It is a separate piece of work.

## Anti-goals (a failure even if it works)

- A tool returns another user's data, or takes a user id from the tool's input.
- A response or a log contains an OAuth token, an AI key or another secret.
- Signing in to the web app changes or breaks.
- A tool reaches the database or another module's internals directly, bypassing the use cases.

## Approaches considered

1. **Inside the app** (chosen by the user). The `/api/mcp` route lives in the Next.js app, and the tools live in a new backend module. It deploys with Jobak, the tools call the use cases directly, and the architecture tests cover the code.
2. **A separate project** in a root `tools/mcp-server/` folder, with its own Vercel project, calling Jobak over HTTP. Jobak's API accepts only browser sessions today, so it would also need to accept Clerk OAuth tokens. That means two deployments to keep in step. Rejected for that cost.

## Design

### Where the code goes

```
src/backend/modules/mcp/
  index.ts              entry: getMcpModule()
  composition.ts        builds the server's dependencies (the other modules' use cases)
  server.ts             registerJobakTools(server, resolveUser): registers every tool
  tools/                one file per tool: name, description, input schema, handler
    list-job-matches.tool.ts
    bookmark-job.tool.ts
    get-job-preferences.tool.ts
    list-saved-cvs.tool.ts
    get-saved-cv.tool.ts
  lib/tool-result.ts    turns a result or a Jobak exception into an MCP tool result
src/app/api/mcp/route.ts    thin: createMcpHandler + Clerk instrumentation; GET/POST/DELETE
src/app/.well-known/oauth-protected-resource/api/mcp/route.ts   the OAuth metadata (RFC 9728: the resource path is appended), built with generateProtectedResourceMetadata and the app's own publishable key
src/shared/mcp/mcp-auth.ts  the resource URL and Clerk options, shared by both routes
src/app/.well-known/oauth-authorization-server/route.ts     optional relay for older clients
```

Libraries:
- `mcp-handler@^2` (Vercel's adapter);
- `@modelcontextprotocol/server@^2.3`;
- `@clerk/mcp-tools@^1.2`, imported from `@clerk/mcp-tools/next`.

This repo already has `@clerk/nextjs` 7.9.25 (≥ 7.9.5 is needed for the audience check), zod 4.6 and Node ≥ 22.12. Use current names only: `clerkInstrumentHandler`, `clerkInstrumentServer`, `isClerkAuthInfo`, `protectedResourceMetadataHandler`, `metadataCorsHandler`, `authorizationServerMetadataHandler`. The 0.9 names (`withMcpAuth`, `verifyClerkToken`, `protectedResourceHandlerClerk`) are gone.

### Who is calling

- **With Clerk:**
  - `clerkInstrumentHandler(handler, { resourceUrl: MCP_RESOURCE_URL, requiredScopes: ["profile"] })` verifies the OAuth token on every request and answers 401 with the metadata pointer when there is none.
  - A tool reads `ctx.http?.authInfo`, narrows it with `isClerkAuthInfo` and takes `authInfo.extra.userId`, the Clerk user id.
- **Mapping to a Jobak user:**
  - The auth module gains `resolveUser.execute(externalId): Promise<PublicUser | null>`. It is the second half of today's `GetCurrentUserUseCase`: find by external id, create the row just in time, and return null for an id Clerk no longer knows.
  - `GetCurrentUserUseCase` then calls it, so there is one copy of that logic.
  - A null user is a tool error ("sign in again"), never a fallback.
- **Local mode:**
  - With `AUTH_ENABLED=false` the route skips the Clerk wrapper and resolves every call as `LOCAL_OWNER_EXTERNAL_ID`.
  - The `.well-known` routes answer 404, because there is no OAuth to describe.
  - A self-hoster who exposes a local-mode instance has an open `/api/mcp`, exactly as their dashboard is already open. The guide says so.
- **Where the user id comes from:** the token, always. No tool's input schema has a user id.
- **Clerk telemetry:** first shipped with reporting to Clerk off (`reporting: false`). On 2026-12-25 the developer chose to follow Clerk's setup fully, so reporting is on, Clerk's default: tool calls and refused requests, with the Clerk user id, go to the Clerk instance.

### The tools (v1)

| Tool | Input | Calls | Returns |
|---|---|---|---|
| `list_job_matches` | `limit` (1–50, default 20) | `jobSearch.listUserJobs` | the best matches first, trimmed to the fields an assistant needs: id, title, company, location, work mode, score, link and bookmark state |
| `bookmark_job` | `jobId`, `bookmarked` | `jobSearch.setBookmark` | `{ bookmarked }` |
| `get_job_preferences` | none | `preferences.get` | the stored preferences, or a note that onboarding isn't done (with the app's link) |
| `list_saved_cvs` | none | `applicant.get` | name and each CV's id, label, pages and dates, without the text |
| `get_saved_cv` | `id` | `applicant.get` | that CV's text (not found → tool error) |

Notes on the tools:
- Input schemas are zod, one per tool file, using the same limits as the shared contracts.
- Each description says what the tool is for, so the assistant picks it well.

### Errors and limits

- `lib/tool-result.ts` maps Jobak exceptions (`NotFoundError`, `ValidationError`…) to an MCP tool error (`isError: true`) carrying the user-facing message from `src/shared/errors/error-codes.ts`.
- Anything unexpected is logged and becomes a generic "Jobak couldn't do that right now".
- A new rate-limit policy, `mcp`, allows 120 calls/min per user. Every tool call runs `enforceRateLimit("mcp", userId)` first.

### Tests

- **Integration** (`tests/integration/mcp/`), against real Postgres in local mode, through the route handler with JSON-RPC requests:
  - `initialize`, then `tools/list`, which names the five tools;
  - each tool's happy path;
  - `get_saved_cv` with an unknown id;
  - `bookmark_job` on a job that doesn't exist;
  - `limit` out of range is refused.
- **Unit:**
  - `resolveUser` (existing row, first sight, deleted upstream);
  - `tool-result` mapping.
- **Architecture:** a new rule, `mcp-tools`:
  - every file in `modules/mcp/tools/` is registered in `server.ts`;
  - no tool's input schema has a `userId` / `user_id` key;
  - tools import other modules only through their `index.ts`.
- **Clerk mode** isn't covered by an automated test (it needs a real Clerk token). It is checked by hand after deployment with Clerk's `clerk agents mcp check <url>` and a real client, as the guide describes.

### Configuration

| Variable | Where | Value |
|---|---|---|
| `MCP_RESOURCE_URL` | Vercel (production / preview), `.env.local` | `https://jobak.net/api/mcp` (production), `http://localhost:3000/api/mcp` (local) |

Clerk Dashboard, done once per instance:
- **Register the server:** Agents → MCP servers → Add, with the full `/api/mcp` URL.
- **Let clients register themselves:** turn on "Allow public clients to connect" (Client ID Metadata Documents). The older "enable Dynamic Client Registration" step is no longer the way.
- **Include Audience:** must be on.

The proxy matcher already covers `/api/mcp`. `clerkMiddleware()` there does no harm because nothing calls `auth.protect()`, so no proxy change is needed.

### Docs

- `docs/technical/features/mcp-server.md`: how it works, the tools, then **Deploy on Vercel**, **Set up Clerk** and **Connect a client**:
  - Claude.ai custom connector;
  - Claude Desktop / Claude Code;
  - Cursor;
  - stdio-only clients through `npx mcp-remote <url>`;
  - local mode.
- `docs/business/19-ai-assistants.md` plus its row in `docs/business/README.md`.
- An "MCP server" section in `AGENTS.md`: the user id comes from the token, a tool calls a use case, and one file per tool.
- Run `node docs/site/tools/build.mjs`.

### Why `/api/mcp` and not `/mcp`

`eslint.config.mjs` stops anything in `src/app/` outside `src/app/api/` from importing `@/backend`, with no exceptions. A route at `src/app/mcp/` would break that rule. Under `src/app/api/mcp/` it is a backend route like the others. It doesn't use `withMiddlewares`, because the MCP handler and Clerk do that job, so the `api-routes` and `route-auth` architecture tests each get one exception line with that reason. The `.well-known` route imports only `@/shared` and Clerk, never the backend.

## Left to the builder

- The exact fields `list_job_matches` keeps, and the wording of each tool description.
- Whether the optional `oauth-authorization-server` route is needed. Add it if a client in testing asks for it.
- CORS on `/api/mcp` for browser clients such as MCP Inspector. Add it only if testing needs it, following the `@clerk/mcp-tools` Next.js recipe.
