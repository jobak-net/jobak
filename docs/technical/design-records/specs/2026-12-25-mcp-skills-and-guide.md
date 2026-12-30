# MCP skills and the AI assistants guide — design

**Status:** proposed, 2026-12-25. Follows [the MCP server design](2026-12-24-mcp-server.md).

## Why

The MCP server (`/api/mcp`) works on staging. Its five tools are built around job matches, and job listings aren't working yet: on staging, `list_job_matches` returns nothing. The parts of Jobak that do work are the AI tools (cover letter, CV review, CV tailor, HR email), plus LiveKit interview practice and Apify job collection. The developer wants the MCP server to offer what works now; job listings will be redone properly later.

Two things are missing:

1. **The AI tools, inside an assistant.** When someone uses Jobak from Claude, Cursor or ChatGPT, the assistant is already an AI. What Jobak adds is its method, the versioned skills in `jobak-net/career-agent-skills` (the same ones behind "Use in your own AI" on each tool page), and the user's own data (their saved CVs and preferences). The developer chose the skills as the easy solution: Jobak hands over the method, and the assistant writes.
2. **A guide for users.** Nothing in the app tells a Jobak user that the MCP server exists or how to connect to it. The only guide today is for the developer (`docs/technical/features/mcp-server.md`).

## Goals

- **Four new MCP tools**, one per skill: `cover_letter_skill`, `cv_review_skill`, `cv_tailor_skill` and `hr_email_skill`. Each returns the skill's latest released `SKILL.md`, plus a short Jobak note telling the assistant to use the user's saved CV and preferences rather than ask for an upload.
- **A dashboard page, `/dashboard/ai-assistants`** ("AI assistants" in the sidebar). It explains what the MCP server is, how it works and how to connect each client, and lists the tools.
- **One new endpoint** gives the page the server's address and its tool list. The page then always matches what the server really offers, on staging, in production and in local mode.

## Non-goals

- **Jobak's server-side AI tool pipelines over MCP.** That would mean running `WriteCoverLetterUseCase` and the others on the user's AI key, with calls of up to 2 minutes, plus provider costs and an AI key in Jobak. Not now.
- **MCP prompts or resources.** Tools only, because every client supports tools. Prompts could come later if users ask for them.
- **Apify, LiveKit and Steel over MCP.** Their credentials live only in the user's browser, and the docs promise that Jobak's server never sees them. LiveKit is also a voice call. The page says in one line that these stay in the web app.
- **Changing the job-match tools.** They stay as they are until job listings are redone.
- **Saving anything the assistant writes back into Jobak.**
- **Picking an older skill version.** The tools always return the latest released version.

## Anti-goals (a failure even if it works)

- A skill tool returns something that isn't the released `SKILL.md` from the configured repository, such as an unlisted draft folder. The existing use cases already refuse unlisted versions; the tools must go through them.
- The page shows a wrong address, for example production's address on staging, or a hard-coded `jobak.net`. A user who copies it would connect to the wrong server or fail to sign in.
- The page's tool list drifts from the server's real list.
- The frontend imports `src/backend`, or redefines a type outside `src/shared/contracts/`.
- A skill tool or the endpoint leaks a secret: `SKILLS_GITHUB_TOKEN`, a Clerk key or an AI key.

## Constraints

- The project rules in `AGENTS.md` all apply:
  - **MCP tools:** one file per tool in `src/backend/modules/mcp/tools/`, listed in `tools/index.ts`, calling another module only through its entry (`@/backend/modules/ai-tools`). The user always comes from the token. The `mcp-tools` architecture test checks this.
  - **API routes:** wrapped in `withMiddlewares`, inputs validated with Zod, a contract in `src/shared/contracts/`.
  - **Frontend:** a vertical-slice module with `index.ts` and `server.ts`. The page is metadata, then the loader, then the view. On the server, data comes through `serverFetch`.
  - **Tests:** in the root `tests/` folder. The integration tests make no network calls.
- **Skills come from GitHub.** They are read through the existing `ai-tools` skills use cases (`skills.list` for the latest version, `skills.get` for the content). Those use cases already have a manifest cache, a timeout and the `skills-github` rate limit. Skill names in the repository: `cover-letter`, `cv-review`, `cv-tailor`, `email-hr`. Note `email-hr`, not `hr-email`.
- **The address the page shows:**
  - auth on: `MCP_RESOURCE_URL`, the audience every token is checked against;
  - local mode (`AUTH_ENABLED=false`): the browser's own address (`window.location.origin`) plus `/api/mcp`, built on the page. The server can't know it, because the page loads its data through `serverFetch`, which sees the internal request: `API_BASE_URL` when that's set, otherwise a rebuilt host with a guessed protocol. Only the browser knows the address the user actually reached Jobak on, including on a LAN, behind a proxy, or in Docker. *(My call, after the builder check.)*

## Approaches considered

**How the skills reach the assistant**

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **Tools**, one per skill | The assistant calls them by itself when the user asks for a cover letter, a review and so on. Works in every client. Four more tools in the list. |
| B | MCP prompts, which the user picks from a menu | The assistant never reaches for them on its own, and Cursor and ChatGPT barely support them. |
| C | Both | More code, for users who like a menu. |

**Where the guide lives**

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **A dedicated page**, `/dashboard/ai-assistants` | Room for "how it works", per-client steps and the tool list. One more sidebar item. |
| B | A Settings tab, next to Job collection and Interview practice | Settings is for configuring, and there is nothing to configure here. Cramped. |

The developer chose A for both ("tools and a dedicated page").

## Design

### The skill tools

Four tool files, one per skill. They share one small helper that builds a skill tool from `{ name, skill, title, description }`, so each file is a few lines.

Each tool:
- takes no input;
- is read-only (`readOnly: true`) and idempotent;
- on a call:
  1. asks `skills.list.execute(<skill>)` for the latest version;
  2. asks `skills.get.execute(<skill>, latest)` for the content;
  3. returns JSON:

     ```json
     {
       "skill": "cover-letter",
       "title": "Cover letter",
       "version": "1.0.0",
       "jobak": "<the note below>",
       "instructions": "<SKILL.md as written>"
     }
     ```

The note is the same for all four. In substance it says:

- The user's CVs are saved in Jobak. Call `list_saved_cvs`, then `get_saved_cv`. Ask the user for a CV only when none is saved, or when they want a different one.
- Their target roles and other preferences come from `get_job_preferences`.
- The name for applications is the `name` field of `list_saved_cvs`. When it's `null`, use the name on the CV.
- Follow the instructions below, and write the result in this conversation. Jobak doesn't save it.

The descriptions must make an assistant call the tool first. For example, `cover_letter_skill`: "Jobak's method for writing a cover letter. Call it first whenever the user asks for a cover letter, then follow its instructions with the user's saved CV."

Errors go through `runTool`, like every other tool:
- a missing skill or version is a `NotFoundError`, which gives a tool error with the shared message;
- GitHub being down or over its limit becomes the shared "service unavailable" message;
- the `mcp` rate limit still applies to every call.

### The endpoint

`GET /api/v1/ai-assistants` uses `withMiddlewares` with `auth: "required"` (in local mode that's the local owner, as on every route). It answers with a new contract, `AiAssistantsInfo` in `src/shared/contracts/ai-assistants.ts`:

```ts
{
  serverUrl: string | null;   // auth on: MCP_RESOURCE_URL, or null when it isn't set. Local mode: always null; the page builds it from the browser's address
  signIn: boolean;            // true when auth is on: the client signs in with the Jobak account
  tools: Array<{
    name: string; title: string; description: string; readOnly: boolean;
    group: "writing" | "profile" | "jobs";   // the page's section; the type lives in the contract
  }>;
}
```

- **`group` is a new field on `JobakTool`**, so every tool says where the page shows it, and a tool added later can't fall out of the groups. The tool files set it: the four skill tools `writing`; `list_saved_cvs`, `get_saved_cv` and `get_job_preferences` `profile`; `list_job_matches` and `bookmark_job` `jobs`. The group type is defined in the contract and used by the backend. *(My call, after the builder check.)*

- `tools` comes from `JOBAK_TOOLS`, the same list the server registers, so the page can't drift.
- Clerk's own `submit_feedback` isn't in the list. When `signIn` is true, the page mentions it in one line.
- The work lives in the MCP module, behind its entry (`@/backend/modules/mcp`). The route stays thin.

### The page

`/dashboard/ai-assistants`, labelled "AI assistants" at the end of the "AI tools" group in `DASHBOARD_NAV`. Its code is a new frontend module, `src/frontend/modules/ai-assistants/`. The loader uses `serverFetch<AiAssistantsInfo>` and the view renders that data.

Sections, top to bottom:

1. **What it is.** One paragraph: use Jobak from inside Claude, ChatGPT, Cursor and other assistants, with your saved CVs and preferences and Jobak's writing methods.
2. **How it works.** Three steps:
   1. Add Jobak to your assistant, using the address below.
   2. Sign in with your Jobak account, once. In local mode this step is skipped.
   3. Ask: "Review my saved CV", "Write a cover letter for this job: …", "Tailor my CV to this posting", "Write an email to the recruiter at …".

   Under the steps, one line: "Your assistant writes; Jobak gives it your data and its method. Nothing it writes is saved in Jobak."
3. **The address**, with a Copy button.
   - Auth on: `serverUrl`, or "Not set up on this server yet" when it's `null`.
   - Local mode: the browser's own address plus `/api/mcp`, built on the page and shown after hydration, so the server and client render the same thing first.
4. **Connect your assistant**, with steps for each client, using the real address:
   - **Claude (web and desktop):** Settings → Connectors → Add custom connector → name "Jobak", paste the address → Connect, then sign in.
   - **Claude Code:** `claude mcp add --transport http jobak <address>` (copyable), then `/mcp` → jobak → Authenticate. Add `-s user` to have it in every project.
   - **Cursor:** add `{ "mcpServers": { "jobak": { "url": "<address>" } } }` to `~/.cursor/mcp.json` (copyable), then connect it in Cursor's MCP settings.
   - **Other assistants:** any client that supports remote MCP servers over HTTP with OAuth sign-in.
   - **In local mode,** the Claude web and desktop section says these connect from Anthropic's servers and need a public HTTPS address, so they can't reach a local Jobak, and points to Claude Code or Cursor. The other sections are the same in both modes, apart from the sign-in step. *(My call, after the builder check.)*
5. **What your assistant can do.** The tool list from the endpoint, grouped by each tool's `group`: "Writing with Jobak's methods" (`writing`), "Your CVs and preferences" (`profile`) and "Jobs" (`jobs`), with each tool's title and description. Tools that change something are marked; today that's only `bookmark_job`.
6. **Good to know:**
   - It only ever sees your own data.
   - Interview practice, job collection and company research stay in the web app, because their keys never leave your browser.
   - You can disconnect from your assistant's settings.

### Docs

- `docs/technical/features/mcp-server.md`: add the skill tools and the page, and say that the user guide is the page.
- `docs/business/19-ai-assistants.md`: the user flow now starts at the page.
- Wherever a doc says "five tools", it now says nine.
- Run `node docs/site/tools/build.mjs`.

## Testing

- **Unit:** the skill helper, with fake use cases:
  - it asks for the latest version, returns the content as written, and adds the note;
  - a `NotFoundError` from the use case passes through.
- **Integration (`tests/integration/mcp/`):**
  - `tools/list` names nine tools, and none takes a user id (today's test, with nine instead of five). The four skill tools take no input at all.
  - Each skill tool returns its skill with the note. GitHub is stubbed, so the tests make no network calls; how is left to the builder, for example a stand-in `fetch` scoped to the test, or injecting the repository's dependencies.
  - `GET /api/v1/ai-assistants`:
    - local mode: `serverUrl: null` and `signIn: false`;
    - auth on: `MCP_RESOURCE_URL` and `signIn: true`, or `null` when it isn't set;
    - the tool names match `tools/list`, and each has its group.
- **Architecture:** the existing rules cover the new tool files, route and module.
- **E2E (optional):** the page renders in local mode with the address and the list.

## Left to the builder

- The icon in the sidebar.
- Wording, apart from the meaning fixed above.
- The page's exact layout and components, such as the per-client steps as tabs or a list. Reuse `src/frontend/shared/ui` where it fits.
- How the copy buttons work.
- How the integration tests stub GitHub.
- The helper's file name.
