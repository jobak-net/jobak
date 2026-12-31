# MCP server

Jobak can be used from inside an AI assistant: Claude, ChatGPT, Cursor or any
other app that speaks the [Model Context Protocol](https://modelcontextprotocol.io).
The member adds Jobak to their assistant once and signs in with their Jobak
account. After that the assistant can read their preferences and saved CVs,
follow Jobak's own methods for a cover letter, a CV review, CV tailoring or an
email to HR, and read and bookmark their job matches. For example: "review my
saved CV" or "write a cover letter for this job: …".

Members find how to connect on the **MCP** page of the dashboard
(`/dashboard/mcp`, see [The guide page](#the-guide-page)).

It is a second way in to the same features, next to the web app. The endpoint
lives inside the app at **`/api/mcp`** and deploys with it.

- Spec: [2026-12-24-mcp-server.md](../design-records/specs/2026-12-24-mcp-server.md);
  skill tools and the guide page: [2026-12-25-mcp-skills-and-guide.md](../design-records/specs/2026-12-25-mcp-skills-and-guide.md)
- Business flow: [19. AI assistants](../../business/19-ai-assistants.md)

## How it works

<!-- diagram: mcp-request -->
```mermaid
flowchart LR
    client["AI assistant<br/>(Claude, Cursor…)"]:::ext
    route["/api/mcp<br/>src/app/api/mcp/route.ts"]:::be
    clerk{"Clerk checks the<br/>OAuth token"}:::logic
    meta["/.well-known/oauth-protected-resource/api/mcp"]:::be
    run["runTool<br/>caller → rate limit → tool"]:::logic
    uc["A module's use case<br/>(job-search, preferences, applicant, ai-tools skills)"]:::be
    db[("Postgres")]:::db

    client -->|"JSON-RPC over HTTP"| route --> clerk
    clerk -->|"no token: 401"| client
    client -.->|"reads, then signs in with Clerk"| meta
    clerk -->|"valid"| run --> uc --> db

    classDef be fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
```

1. **The endpoint** (`src/app/api/mcp/route.ts`) is built with Vercel's
   [`mcp-handler`](https://github.com/vercel/mcp-handler) on MCP SDK 2.x. It
   is stateless, needs no Redis, and answers `GET`, `POST` and `DELETE`.
2. **With auth on**, Clerk's `clerkInstrumentHandler` (`@clerk/mcp-tools/next`)
   checks the bearer token on every request: its signature, its audience
   (`MCP_RESOURCE_URL`) and the `profile` scope.
   - With no valid token, it answers **401** with a pointer to the metadata
     route. The client reads that route, sends the member to Clerk to sign in,
     and comes back with a token.
   - Clerk's default lets the protocol's discovery calls (`initialize`,
     `tools/list`, `ping`) through without a token, so a client can see which
     tools exist before signing in. They return only names, descriptions and
     input schemas, never anyone's data. Every `tools/call` needs a token.
3. **Every tool call runs through `runTool`** (`src/backend/modules/mcp/lib/run-tool.ts`),
   the MCP version of `withMiddlewares`:
   1. **Who is calling.** `resolveCaller` takes the Clerk user id from the
      verified token, never from the tool's input, and maps it to the Jobak
      user with the auth module's `resolveUser`.
      - That is the same lookup a browser session uses, including creating
        the user's row on first sight.
      - A token for a user deleted since is refused.
   2. **The rate limit.** The `mcp` policy allows 120 calls a minute per user,
      for all tools together.
   3. **The tool**, which calls a module's use case.
   4. **Errors.**
      - A Jobak exception becomes a tool error with the shared message from
        `src/shared/errors/error-codes.ts`, plus its developer detail.
      - Anything else is logged as `[mcp] <tool> failed` and answered with the
        generic "Couldn't do that right now". No message, path or stack
        reaches the client.
4. **In local mode** (`AUTH_ENABLED=false`) there is no OAuth. Every call is the
   local owner, as in the web app, and the metadata route answers 404.

Clerk's MCP reporting is on, as Clerk sets it up by default:
- **What is sent:** `clerkInstrumentHandler` reports each tool call and each
  refused request, with the Clerk user id, to the Clerk instance of
  `CLERK_SECRET_KEY`. They show up in that instance's dashboard.
- **To stop it:** add `reporting: false` to `getMcpAuthOptions()` in
  `src/shared/mcp/mcp-auth.ts`.
- **An extra tool:** `clerkInstrumentServer(server)` adds `submit_feedback`,
  which lets an assistant tell Clerk where it got stuck. It appears only in
  Clerk mode.

## The tools

| Tool | Input | Returns | Changes data |
|---|---|---|---|
| `list_job_matches` | `limit` 1–50, default 20 | the best matches first: id, title, company, location, workplace, type, salary, score, link, posted date, bookmark state, match reasons. With no preferences yet: `jobs: []` and a note | no |
| `bookmark_job` | `jobId`, `bookmarked` | `{ bookmarked }` | yes |
| `get_job_preferences` | — | the saved preferences, or `null` and a note | no |
| `list_saved_cvs` | — | the applicant's name and each CV's id, label, source, pages and dates, without the text | no |
| `get_saved_cv` | `id` | one of the caller's CVs, with its text. Another user's id is "not found" | no |
| `list_saved_answers` | — | the facts the caller keeps for application forms (expected salary, notice period…), as `{ label, answer }` in their order | no |
| `cover_letter_skill` | — | Jobak's cover-letter method (skill `cover-letter`) | no |
| `cv_review_skill` | — | Jobak's CV-review method (skill `cv-review`) | no |
| `cv_tailor_skill` | — | Jobak's CV-tailoring method (skill `cv-tailor`) | no |
| `hr_email_skill` | — | Jobak's method for an email to HR (skill `email-hr`) | no |
| `application_questions_skill` | — | Jobak's method for answering an application form's extra questions (skill `application-questions`) | no |

Each tool is one file in `src/backend/modules/mcp/tools/`, listed in
`tools/index.ts`. Each also has a `group` (`writing`, `profile` or `jobs`),
which the guide page uses to sort the list.

### The skill tools

The five writing tools hand the assistant Jobak's method instead of calling a
second AI: the assistant is already the AI, so it writes, with the member's
data from the other tools.

- **Where the methods come from:** the skills repository
  [`jobak-net/career-agent-skills`](https://github.com/jobak-net/career-agent-skills),
  read through the ai-tools module (`getAiToolsModule().skills`), the same
  source as the web app's AI tools. Each call takes the skill's latest
  version. Manifests are cached for 5 minutes and content for good, and reads
  go through the `skills-github` rate limit.
- **What a call returns:** `{ skill, title, version, jobak, instructions }`.
  - `instructions` is the skill's `SKILL.md`.
  - `jobak` is one fixed note (`SKILL_TOOL_NOTE` in `tools/skill-tool.ts`):
    take the CV from `list_saved_cvs` and `get_saved_cv` instead of asking for
    an upload, take the target roles from `get_job_preferences` and the facts
    kept for forms from `list_saved_answers`, use the applicant name from `list_saved_cvs`, and write the result in the
    conversation, because Jobak doesn't save it.
- **No input**, so nothing in a call can change which method or whose data.
- **When GitHub fails:** a missing skill is "not found"; GitHub down is the
  shared "service unavailable" message. Neither shows the repository's URL.

They share one builder, `defineSkillTool({ name, skill, title, description })`
in `tools/skill-tool.ts`; a tool file is a single call to it.

### Not in this version, and why

- **Running Jobak's own AI on the member's key** (the web app's cover letter,
  CV review, CV tailoring and HR email endpoints). The assistant is already
  the AI; the skill tools give it the method instead. Checking the
  assistant's draft afterwards is a possible later step.
- **Company research (Steel), job search on other sites (Apify) and interview
  practice.** Their credentials stay in the member's browser by design.
- **Changing preferences or saving and deleting CVs.** v1 reads these; the
  app is where they change.

## Deploy on Vercel

The endpoint is part of the app, so it ships with every normal deploy. There
is no new project or service, and no Redis.

1. **Set the env var** (Vercel → Project → Settings → Environment Variables):

   | Variable | Environment | Value |
   |---|---|---|
   | `MCP_RESOURCE_URL` | Production | `https://jobak.net/api/mcp` |

   It must be exactly the URL clients connect to, because it is the audience
   every token is checked against.
   - **Previews:** a token for production is refused on a preview URL. To try
     MCP sign-in on a preview, give it a stable URL (a branch domain) and set
     `MCP_RESOURCE_URL` to that URL for the Preview environment.
   - **Deployment Protection:** Vercel Authentication covers preview URLs by
     default. An assistant then gets Vercel's own 401 or redirect, and never
     reaches the endpoint or its metadata. Turn it off for that URL, under
     Settings → Deployment Protection (on Pro, an exception for the one
     domain is enough). The bypass header doesn't help, because clients don't
     send it while they discover how to sign in.
2. **Set up Clerk** (next section).
3. **Redeploy**, so the new variable is read.
4. **Check it:**

   ```bash
   # JSON naming the resource and Clerk as its authorization server
   curl https://jobak.net/.well-known/oauth-protected-resource/api/mcp

   # 401 with a WWW-Authenticate header pointing at the URL above
   curl -i -X POST https://jobak.net/api/mcp \
     -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_saved_cvs","arguments":{}}}'
   ```

It needs no other new variable: the endpoint verifies tokens with the Clerk keys
the app already uses (`CLERK_SECRET_KEY`, and `CLERK_PUBLISHABLE_KEY` or
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, read through `getClerkKeys()`), so the
runtime name works as it does for the rest of the app. `CLERK_API_URL` is
optional, as everywhere else in the app. When set, both the token checks and
the reports use it.

## Set up Clerk

Do this once, on the **production** instance (and the development instance
if you test sign-in locally over a tunnel):

1. **Register the server.** In the Clerk Dashboard, go to **Agents → MCP
   servers → Add MCP server**. Enter `https://jobak.net/api/mcp`. Or use the
   Clerk CLI: `clerk agents mcp configure https://jobak.net/api/mcp`.
2. **Check the OAuth settings.** Under **OAuth applications → Settings**:
   - **Publish CIMD support:** on. Claude and other current clients register
     themselves with a Client ID Metadata Document.
   - **Client admission:** *Any compatible CIMD client*. Claude.ai and Claude
     Code aren't pre-registered.
   - **Publish DCR support:** off, unless a client fails with "registration
     not supported". Clerk marks it deprecated; it is only for older
     clients.
   - **Allowed scopes** and **Default scopes for dynamic clients:** both
     include `profile`. The endpoint requires it, and a token without it gets
     a 403 `insufficient_scope`.
   - **Include Audience:** on. The endpoint accepts only tokens whose `aud`
     is exactly `MCP_RESOURCE_URL`; with this off, every token is refused.
     **Refresh token backfills audience:** on, so older sign-ins gain it.
   - **Access token format:** either. JWTs are checked against the
     instance's keys; opaque tokens are checked with Clerk, for the same
     audience.
3. **Check it** with `clerk agents mcp check https://jobak.net/api/mcp`.

Nothing changes in the proxy. `clerkMiddleware()` runs on `/api/mcp` like on
every API route, but nothing there calls `auth.protect()`, so the endpoint's
own 401 reaches the client.

## The guide page

`/dashboard/mcp` ("MCP" in the sidebar, under AI tools) is the member's
guide. Its code is the `ai-assistants` frontend module. Its first address,
`/dashboard/ai-assistants`, redirects here permanently (308, `redirects()` in
`next.config.ts`). It shows, in order:

- **The server address**, on its own under the title, with the page's one
  accent Copy button.
  - With auth on, it is `MCP_RESOURCE_URL`: the one address tokens are issued
    for. When that variable is missing, the page says so instead of showing a
    wrong address.
  - In local mode, it is the browser's own origin plus `/api/mcp`, so a
    self-hosted copy shows its real address.
- **Steps for each assistant**, as tabs: Claude (web and desktop), Claude
  Code, Cursor and Other, each with numbered steps and a ready-to-copy command
  or configuration. Claude comes first with sign-in on, Claude Code in local
  mode. With no address yet, the commands aren't offered, so
  nothing broken can be copied. In local mode, the Claude web and desktop step says why it
  can't work: their connectors run on Anthropic's servers and can't reach the
  member's machine.
- **An example exchange**, beside the steps: the member picks a request
  (review my CV, cover letter, tailor my CV, email a recruiter) and sees the
  Jobak tools an assistant calls for it, in order, then the gist of its
  answer. The requests and their calls are `EXAMPLE_REQUESTS` in
  `lib/examples.ts`; the titles shown are the server's own, and a call to a
  tool the server doesn't offer is left out.
- **The tools**, in three columns (writing, CVs and preferences, jobs), each
  with a plain one-line summary from `toolSummary` (the server's descriptions
  are written for the assistant), its name, and
  `bookmark_job` marked "Can change your data". With auth on, it also names
  Clerk's `submit_feedback`.
- **Three facts**: own data only, what stays in the web app, how to
  disconnect.

The page reads all of this from **`GET /api/v1/ai-assistants`** (signed in),
which answers `AiAssistantsInfo` from `src/shared/contracts/ai-assistants.ts`:
`{ serverUrl, signIn, tools }`. `serverUrl` is `null` in local mode, and when
`MCP_RESOURCE_URL` is missing; `tools` is `JOBAK_TOOLS`'s name, title,
description, `readOnly` and `group`, so the page never lists a tool the server
doesn't have.

## Connect a client

The member needs only the URL; each client opens a Clerk sign-in the first
time. The guide page shows the same steps, with the address filled in.

| Client | How |
|---|---|
| **Claude.ai / Claude Desktop** | Settings → Connectors → **Add custom connector** → URL `https://jobak.net/api/mcp` → **Connect**, then sign in to Jobak |
| **Claude Code** | `claude mcp add --transport http jobak https://jobak.net/api/mcp`, then run `/mcp` in a session to sign in |
| **Cursor** | `.cursor/mcp.json`: `{ "mcpServers": { "jobak": { "url": "https://jobak.net/api/mcp" } } }`, then sign in when Cursor asks |
| **A client that only runs local (stdio) servers** | `npx -y mcp-remote https://jobak.net/api/mcp` as its command |

A connected member can then ask things like:

- "Review my saved CV."
- "Write a cover letter for this job: …"
- "Tailor my CV to this posting."
- "Write an email to the recruiter at …"

## Local mode

```bash
AUTH_ENABLED=false pnpm dev
# endpoint: http://localhost:3000/api/mcp, no sign-in
claude mcp add --transport http jobak-local http://localhost:3000/api/mcp
```

Every call is the local owner. **Don't expose a local-mode instance to the
internet:** like its dashboard, its MCP endpoint would be open to anyone.

To try Clerk mode locally:
- set `AUTH_ENABLED=true` and `MCP_RESOURCE_URL=http://localhost:3000/api/mcp`
  with your development Clerk keys;
- register that URL on the development instance.

Hosted clients such as Claude.ai can't reach `localhost`, so use Claude Code or
MCP Inspector, or a tunnel with its URL as `MCP_RESOURCE_URL`.

## Adding a tool

1. Write `src/backend/modules/mcp/tools/<name>.tool.ts` with `defineTool({ name, title, description, input, readOnly, group, run })`.
   For another skill from the skills repository, use `defineSkillTool(…)`
   instead.
   - `input` is a `z.object(…)` and never includes a user id.
   - `run(user, args)` calls a module's use case through its entry
     (`@/backend/modules/<name>`).
2. Add it to `JOBAK_TOOLS` in `tools/index.ts`.
3. Add integration tests in `tests/integration/mcp/`, using
   `callTool(handler, name, args)` from `tests/support/mcp.ts`.

The `mcp-tools` architecture rule fails on:
- a tool file missing from the list;
- a user id in a tool's input;
- an import of a file inside another module.

## Files

| File | What it is |
|---|---|
| `src/app/api/mcp/route.ts` | the endpoint: local or Clerk handler, chosen per request |
| `src/app/.well-known/oauth-protected-resource/api/mcp/route.ts` | OAuth metadata (RFC 9728); 404 in local mode |
| `src/shared/mcp/mcp-auth.ts` | `MCP_RESOURCE_URL`, the `profile` scope; Clerk reporting left on |
| `src/backend/modules/mcp/server.ts` | `registerJobakTools(server)` |
| `src/backend/modules/mcp/lib/caller.ts` | `resolveCaller`: who the call runs as |
| `src/backend/modules/mcp/lib/run-tool.ts` | `runTool`: caller → rate limit → tool → result or error |
| `src/backend/modules/mcp/tools/` | one file per tool, and `index.ts`, the list |
| `src/backend/modules/mcp/tools/skill-tool.ts` | `defineSkillTool`, `readSkill` and `SKILL_TOOL_NOTE`, shared by the five skill tools |
| `src/backend/modules/mcp/lib/assistants-info.ts` | `buildAssistantsInfo`: what the guide page shows |
| `src/app/api/v1/(ai-tools)/ai-assistants/route.ts` | `GET /api/v1/ai-assistants` |
| `src/shared/contracts/ai-assistants.ts` | `AiAssistantsInfo`, `AiAssistantTool`, the tool groups |
| `src/frontend/modules/ai-assistants/` | the MCP page's module: loader, view, components, address, copy and example helpers |
| `src/app/(protected)/dashboard/mcp/page.tsx` | the guide page, `/dashboard/mcp` |
| `src/backend/modules/auth/application/use-cases/resolve-user.use-case.ts` | a Jobak user for a provider id (sessions and tokens) |
| `tests/integration/mcp/clerk-mode.test.ts` | auth on: discovery, a signed-in call, repeated and concurrent calls, reporting, and every refused token (missing, expired, wrong or missing audience, another instance's key, a session token, no `profile`) |
| `tests/integration/mcp/skills*.test.ts` | the skill tools: a returned method, a missing skill, GitHub down |
| `tests/integration/mcp/ai-assistants.test.ts` | `GET /api/v1/ai-assistants` |
| `tests/support/github-skills.ts` | a stand-in for the skills repository's raw files on GitHub |
| `tests/support/clerk.ts` | a fake Clerk Backend API on 127.0.0.1 (signing keys, recorded reports) and a token signer; Clerk's own code checks the tokens |
