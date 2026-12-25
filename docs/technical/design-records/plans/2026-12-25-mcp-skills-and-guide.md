# MCP skills and the AI assistants guide: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** add four MCP tools that hand an assistant Jobak's career skills, and a dashboard page, `/dashboard/ai-assistants`, that explains how to connect an assistant and what it can do.

**Architecture:**
- The skill tools are thin MCP tools that call the existing `ai-tools` skills use cases (latest version, then its `SKILL.md`). They wrap the result with a note pointing the assistant at the user's saved CV.
- A new endpoint, `GET /api/v1/ai-assistants`, builds the page's data from the MCP module's own tool list and the auth mode.
- The page is a new frontend module. Its loader reads that endpoint through `serverFetch`. In local mode the address is built in the browser.

**Tech stack:** Next.js 16 route handlers and pages, `mcp-handler` / `@modelcontextprotocol/server`, Zod, `node:test` with tsx, TanStack-free (no client fetching).

**Spec:** [docs/technical/design-records/specs/2026-12-25-mcp-skills-and-guide.md](../specs/2026-12-25-mcp-skills-and-guide.md)

## Global Constraints

- **Project rules.** `AGENTS.md` applies in full: MCP tools, API routes, frontend modules, data fetching, components, tests and documentation.
- **MCP tools.**
  - One `<name>.tool.ts` file per tool in `src/backend/modules/mcp/tools/`, listed in `tools/index.ts`.
  - A tool calls another module only through its entry, here `@/backend/modules/ai-tools`.
  - No user id in any input.
  - A helper in `tools/` must not end in `.tool.ts`.
- **Skill names in the repository:** `cover-letter`, `cv-review`, `cv-tailor`, `email-hr`. Tool names: `cover_letter_skill`, `cv_review_skill`, `cv_tailor_skill`, `hr_email_skill`.
- **Skills go through the use cases.** Always `getAiToolsModule().skills.list` then `.get`, so only versions listed in the manifest are served. Never `GitHubSkillRepository` directly.
- **Groups.** `McpToolGroup = "writing" | "profile" | "jobs"`:
  - `writing`: the four skill tools;
  - `profile`: `list_saved_cvs`, `get_saved_cv`, `get_job_preferences`;
  - `jobs`: `list_job_matches`, `bookmark_job`.
- **Registry order** (`JOBAK_TOOLS`): `list_job_matches, bookmark_job, get_job_preferences, list_saved_cvs, get_saved_cv, cover_letter_skill, cv_review_skill, cv_tailor_skill, hr_email_skill`.
- **The page's address:**
  - auth on: `MCP_RESOURCE_URL` (trimmed), or `null` when unset or blank;
  - local mode: always `serverUrl: null` from the server, and the page shows `window.location.origin + "/api/mcp"`.
- **No hard-coded host** anywhere in the page (`jobak.net`, `localhost`).
- **Offline tests.** Integration tests make no network calls; GitHub is stubbed.
- **Commits.** The developer commits. Executors leave changes in the working tree and do not run `git commit`, so the commit steps below are skipped.

## Review Focus

1. **Local mode on a LAN or behind a proxy** (`http://192.168.1.5:3000`): the page shows that origin's `/api/mcp`, never `localhost` or the server's internal URL. Pinned in Task 3 (`mcpAddress`).
2. **`MCP_RESOURCE_URL` unset or blank with auth on:** the endpoint gives `serverUrl: null`, and the page says "Not set up on this server yet" instead of crashing (today `getMcpResourceUrl()` throws). Pinned in Task 2.
3. **GitHub down or over the `skills-github` limit:** a skill tool returns the shared "service unavailable" tool error, with no stack or URL in the text. Pinned in Task 1.
4. **A skill missing from the repository** (renamed or deleted): the tool returns the shared "not found" tool error, not a crash. Pinned in Task 1.
5. **Copying on plain-http LAN pages,** where `navigator.clipboard` is undefined because the page isn't a secure context: the copy button reports failure and leaves the text selectable, without throwing. Pinned in Task 3 (`copyText`).

---

### Task 1: The four skill tools, with groups on every tool

**Files:**
- Create: `src/shared/contracts/ai-assistants.ts`. This task adds only `McpToolGroup`; Task 2 adds the rest.
- Create: `src/backend/modules/mcp/tools/skill-tool.ts` (the helper and the note)
- Create: `src/backend/modules/mcp/tools/cover-letter-skill.tool.ts`, `cv-review-skill.tool.ts`, `cv-tailor-skill.tool.ts`, `hr-email-skill.tool.ts`
- Modify: `src/backend/modules/mcp/tools/tool.ts` (add `group: McpToolGroup` to `JobakTool`)
- Modify: the five existing `*.tool.ts` files (set `group`), and `tools/index.ts` (nine tools, in the order above)
- Create: `tests/support/github-skills.ts` (the GitHub stub)
- Test: `tests/unit/backend/mcp/tools/skill-tool.test.ts`, `tests/integration/mcp/skills.test.ts`; modify `tests/integration/mcp/mcp.test.ts`

**Interfaces:**
- Produces: `export type McpToolGroup = "writing" | "profile" | "jobs"` and `export const MCP_TOOL_GROUPS: readonly McpToolGroup[] = ["writing", "profile", "jobs"]` in `@/shared/contracts/ai-assistants`.
- Produces: `JobakTool.group: McpToolGroup` (required).
- Produces, in `skill-tool.ts`:
  - `export const SKILL_TOOL_NOTE: string`;
  - `export interface SkillUseCases { list: { execute(skill: string): Promise<SkillVersionsResponse> }; get: { execute(skill: string, version: string): Promise<SkillVersionResponse> } }`;
  - `export interface SkillToolResult { skill: string; title: string; version: string; jobak: string; instructions: string }`;
  - `export async function readSkill(skill: string, skills: SkillUseCases): Promise<SkillToolResult>`;
  - `export function defineSkillTool(spec: { name: string; skill: string; title: string; description: string }): JobakTool`. It sets `input: z.object({})`, `readOnly: true`, `group: "writing"`, and runs `readSkill(spec.skill, getAiToolsModule().skills)`.
- Produces: `startGitHubSkillsStub(skills: Record<string, { title: string; latest: string; content: string } | "missing" | "down">): { stop(): void }` in `tests/support/github-skills.ts`. It replaces `globalThis.fetch` for `https://raw.githubusercontent.com/jobak-net/career-agent-skills/main/…` only (other URLs go to the real fetch):
  - a listed skill serves a valid `skill.json` and `versions/<latest>/SKILL.md`;
  - `"missing"` answers 404;
  - `"down"` answers 500.

  It works because `GitHubSkillRepository` calls the global `fetch` lazily.

- [ ] **Step 1: Write the failing unit test** in `tests/unit/backend/mcp/tools/skill-tool.test.ts`

```ts
test("readSkill asks for the latest version and returns it as written, with the Jobak note", async () => {
    const calls: string[] = [];
    const skills = {
        list: { execute: async (s: string) => { calls.push(`list ${s}`); return { skill: s, title: "Cover letter", description: "", latest: "1.2.0", versions: [] }; } },
        get: { execute: async (s: string, v: string) => { calls.push(`get ${s} ${v}`); return { skill: s, version: v, content: "# Skill\nbody" }; } },
    };
    const result = await readSkill("cover-letter", skills);
    assert.deepEqual(calls, ["list cover-letter", "get cover-letter 1.2.0"]);
    assert.deepEqual(result, { skill: "cover-letter", title: "Cover letter", version: "1.2.0", jobak: SKILL_TOOL_NOTE, instructions: "# Skill\nbody" });
});

test("readSkill lets a NotFoundError through", async () => {
    const skills = { list: { execute: async () => { throw new NotFoundError('No skill "x"'); } }, get: { execute: async () => { throw new Error("not called"); } } };
    await assert.rejects(readSkill("x", skills), NotFoundError);
});

test("the note sends the assistant to the saved CV and preferences", () => {
    for (const name of ["list_saved_cvs", "get_saved_cv", "get_job_preferences"]) assert.ok(SKILL_TOOL_NOTE.includes(name), name);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --import tsx --import ./tests/support/hooks.mjs --test tests/unit/backend/mcp/tools/skill-tool.test.ts`
Expected: it fails with "Cannot find module '@/backend/modules/mcp/tools/skill-tool'". The test imports `readSkill` and `SKILL_TOOL_NOTE` from there, and `NotFoundError` from `@/backend/shared/exceptions`.

- [ ] **Step 3: Implement `skill-tool.ts`, the contract type, and `group` on `JobakTool`.** The note's exact text, which the spec fixes:

```ts
export const SKILL_TOOL_NOTE =
    "The user's CVs are saved in Jobak: call list_saved_cvs, then get_saved_cv, instead of asking for an upload. " +
    "Ask for a CV only when none is saved or the user wants a different one. " +
    "Their target roles and other preferences come from get_job_preferences. " +
    "The name for applications is the name field of list_saved_cvs; when it is null, use the name on the CV. " +
    "Follow the instructions below and write the result in this conversation: Jobak doesn't save it.";
```

- [ ] **Step 4: Run the unit test, expect it to pass**

Run: same command as Step 2. Expected: `# pass 3`, `# fail 0`.

- [ ] **Step 5: Write the failing integration tests**

**`tests/integration/mcp/skills.test.ts`** (local mode, so the integration runner's defaults apply):
- `useTestDatabase()`.
- In `before`, start `startGitHubSkillsStub({ "cover-letter": { title: "Cover letter", latest: "1.0.0", content: "# Cover\n" }, "cv-review": {…}, "cv-tailor": {…}, "email-hr": {…} })`; stop it in `after`.
- Test "each skill tool returns its released skill with the note". For each pair `[cover_letter_skill, cover-letter]`, `[cv_review_skill, cv-review]`, `[cv_tailor_skill, cv-tailor]`, `[hr_email_skill, email-hr]`:
  ```ts
  const r = await callTool(mcp, tool, {});
  assert.equal(r.refused, false, r.text);
  assert.equal(r.data.skill, skill);
  assert.equal(r.data.version, "1.0.0");
  assert.equal(r.data.instructions, content);
  assert.equal(r.data.jobak, SKILL_TOOL_NOTE);
  ```
- Review Focus 4 and 3 each need a different stub, and the repository caches what it has fetched. So each runs in a file of its own, so each file has its own process and a fresh module cache:
  - **`tests/integration/mcp/skills-missing.test.ts`:** stub `{ "cover-letter": "missing" }`. `callTool(mcp, "cover_letter_skill")` gives `refused: true`, and the text starts with `ERROR_MESSAGES["not-found"]`.
  - **`tests/integration/mcp/skills-down.test.ts`:** stub `{ "cover-letter": "down" }`. The result is `refused: true`, the text equals `ERROR_MESSAGES["service-unavailable"]`, and it doesn't contain `githubusercontent`.

**`tests/integration/mcp/mcp.test.ts`:**
- The first test asserts nine names, sorted:
  ```ts
  ["bookmark_job", "cover_letter_skill", "cv_review_skill", "cv_tailor_skill", "get_job_preferences", "get_saved_cv", "hr_email_skill", "list_job_matches", "list_saved_cvs"]
  ```
- Add: the four skill tools' `inputSchema.properties` is empty or absent, and their annotations are `{ readOnlyHint: true }`.

- [ ] **Step 6: Run them and watch them fail**

Run: `pnpm db:test:up`, then `pnpm test:integration`.
Expected: the new skill files fail with "Unknown tool" (refused, `MCP error -32602` or similar), and `mcp.test.ts` fails on the tool list (5 tools instead of 9).

- [ ] **Step 7: Add the four tool files and the groups**

Each tool file is `export const coverLetterSkill = defineSkillTool({ … })`. Exact names and descriptions:
- `cover_letter_skill` / `cover-letter`, title "Cover letter method": "Jobak's method for writing a cover letter for the user. Call it first whenever the user asks for a cover letter, then follow its instructions with the user's saved CV."
- `cv_review_skill` / `cv-review`, title "CV review method": "Jobak's method for reviewing and improving the user's CV. Call it first whenever the user asks for a CV review, feedback on their CV or a better CV, then follow its instructions with the user's saved CV."
- `cv_tailor_skill` / `cv-tailor`, title "CV tailoring method": "Jobak's method for tailoring the user's CV to one job. Call it first whenever the user asks to tailor or adapt their CV to a job posting, then follow its instructions with the user's saved CV."
- `hr_email_skill` / `email-hr`, title "HR email method": "Jobak's method for writing an email to HR, a recruiter or a hiring manager. Call it first whenever the user asks for such an email, then follow its instructions with the user's saved CV."

Set `group` on the five existing tools as listed in Global Constraints, and update `tools/index.ts` to the nine in the registry order.

- [ ] **Step 8: Run all the tests, expect them to pass**

Run: `pnpm test` and `pnpm test:integration`.
Expected: everything passes, including the `mcp-tools` architecture test, which sees the four new files in the registry.

- [ ] **Step 9: Commit** (skipped: the developer commits).

---

### Task 2: `GET /api/v1/ai-assistants`

**Files:**
- Modify: `src/shared/contracts/ai-assistants.ts`. Add `AI_ASSISTANTS_API_PATH = "/api/v1/ai-assistants"`, `AiAssistantTool` and `AiAssistantsInfo`.
- Modify: `src/shared/mcp/mcp-auth.ts`. Add `findMcpResourceUrl(): string | null`; `getMcpResourceUrl()` uses it and still throws when it's `null`.
- Create: `src/backend/modules/mcp/lib/assistants-info.ts`
- Modify: `src/backend/modules/mcp/composition.ts` (`aiAssistantsInfo()`) and `src/backend/modules/mcp/index.ts` (export it)
- Create: `src/app/api/v1/(ai-tools)/ai-assistants/route.ts`
- Test: `tests/unit/backend/mcp/lib/assistants-info.test.ts`, `tests/unit/shared/mcp/mcp-auth.test.ts` (extend), `tests/integration/mcp/ai-assistants.test.ts`

**Interfaces:**
- Consumes: `JOBAK_TOOLS` and `JobakTool.group` (Task 1), `McpToolGroup` (Task 1).
- Produces, in `@/shared/contracts/ai-assistants`:
  ```ts
  export interface AiAssistantTool { name: string; title: string; description: string; readOnly: boolean; group: McpToolGroup }
  export interface AiAssistantsInfo { serverUrl: string | null; signIn: boolean; tools: AiAssistantTool[] }
  ```
- Produces: `buildAssistantsInfo(input: { authEnabled: boolean; resourceUrl: string | null; tools: readonly JobakTool[] }): AiAssistantsInfo`, in `lib/assistants-info.ts`. It gives:
  - `serverUrl`: `authEnabled ? resourceUrl : null`;
  - `signIn`: `authEnabled`;
  - `tools`: the tools in registry order, without `input` or `run`.
- Produces: `aiAssistantsInfo(): AiAssistantsInfo`, exported from `@/backend/modules/mcp`. It reads `isAuthEnabled()`, `findMcpResourceUrl()` and `JOBAK_TOOLS`.

- [ ] **Step 1: Write the failing unit tests**

In `tests/unit/backend/mcp/lib/assistants-info.test.ts`:
- "auth on: the resource URL and sign-in": `buildAssistantsInfo({ authEnabled: true, resourceUrl: "https://jobak.net/api/mcp", tools })` has `serverUrl === "https://jobak.net/api/mcp"` and `signIn === true`.
- "auth on without MCP_RESOURCE_URL: null" (Review Focus 2): `resourceUrl: null` gives `serverUrl: null` and `signIn: true`.
- "local mode: null, no sign-in, even when a resource URL is set": `{ authEnabled: false, resourceUrl: "https://x/api/mcp" }` gives `serverUrl: null` and `signIn: false`.
- "tools keep their order and group, without input or run": using two fake tools, `deepEqual(info.tools, [{ name, title, description, readOnly, group }, …])`.

In `tests/unit/shared/mcp/mcp-auth.test.ts`:
- `findMcpResourceUrl()` gives `null` for an unset or `"  "` value, and the trimmed URL otherwise.
- `getMcpResourceUrl()` still throws `/MCP_RESOURCE_URL/` when the value is unset.

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm test`. Expected: both files fail on missing exports (`buildAssistantsInfo`, `findMcpResourceUrl`).

- [ ] **Step 3: Implement `findMcpResourceUrl`, `buildAssistantsInfo`, `aiAssistantsInfo` and the contract types**

- [ ] **Step 4: Run them, expect them to pass**

Run: `pnpm test`. Expected: unit and architecture tests pass.

- [ ] **Step 5: Write the failing integration test** `tests/integration/mcp/ai-assistants.test.ts` (local mode)

```ts
test("local mode: no address from the server, no sign-in, and the same tools as tools/list", async () => {
    const res = await call<AiAssistantsInfo>(getAiAssistants, { path: AI_ASSISTANTS_API_PATH });
    assert.equal(res.status, 200);
    assert.equal(res.body.serverUrl, null);
    assert.equal(res.body.signIn, false);
    const listed = await mcpRequest(mcp, "tools/list");
    assert.deepEqual(res.body.tools.map((t) => t.name), listed.result.tools.map((t: { name: string }) => t.name));
    for (const tool of res.body.tools) assert.ok(MCP_TOOL_GROUPS.includes(tool.group), tool.name);
});
```

`call` comes from `tests/support/http`. `getAiAssistants` is the route's `GET`.

- [ ] **Step 6: Run it and watch it fail**

Run: `pnpm test:integration`. Expected: it fails because `@/app/api/v1/(ai-tools)/ai-assistants/route` can't be resolved.

- [ ] **Step 7: Add the route**

```ts
export const GET = withMiddlewares({ label: "ai-assistants.info", auth: "required" }, async (): Promise<AiAssistantsInfo> => aiAssistantsInfo());
```

Give it a header comment like the other routes, naming the contract and the guide.

- [ ] **Step 8: Run everything, expect it to pass**

Run: `pnpm test` and `pnpm test:integration`. Expected: everything passes, including the `api-routes`, `auth on routes` and `validation` architecture tests. The route takes no input, so it needs no schema.

- [ ] **Step 9: Commit** (skipped).

---

### Task 3: The page

**Files:**
- Create the module `src/frontend/modules/ai-assistants/`:
  - `index.ts`: exports `AiAssistantsView`;
  - `server.ts`: `import "server-only"`, exports `loadAiAssistantsPage`;
  - `api/ai-assistants.loader.ts`: `requireDashboardUser()`, then `serverFetch<AiAssistantsInfo>(AI_ASSISTANTS_API_PATH)`;
  - `lib/connect.ts`: pure helpers;
  - `lib/copy-text.ts`;
  - `hooks/use-mcp-address.ts`;
  - `components/`: `how-it-works.tsx`, `server-address.tsx`, `connect-steps.tsx`, `tool-list.tsx`, `good-to-know.tsx`, `copy-button.tsx`;
  - `views/ai-assistants-view.tsx`.
- Create: `src/app/(protected)/dashboard/ai-assistants/page.tsx`
- Modify: `src/frontend/modules/dashboard/config/nav-items.ts`. Add `{ href: "/dashboard/ai-assistants", label: "AI assistants", icon: Bot }` at the end of the "AI tools" group.
- Test: `tests/unit/frontend/ai-assistants/lib/connect.test.ts`, `tests/unit/frontend/ai-assistants/lib/copy-text.test.ts`

**Interfaces:**
- Consumes: `AiAssistantsInfo`, `AiAssistantTool`, `MCP_TOOL_GROUPS` and `AI_ASSISTANTS_API_PATH` (Tasks 1–2).
- Produces, in `lib/connect.ts`:
  - `mcpAddress(info: Pick<AiAssistantsInfo, "serverUrl" | "signIn">, browserOrigin: string | null): string | null`. Auth on gives `info.serverUrl`. Local mode gives `` `${browserOrigin}/api/mcp` `` when an origin is known (`null` before hydration).
  - `claudeCodeCommand(url: string): string` gives `claude mcp add --transport http jobak ${url}`.
  - `cursorConfig(url: string): string` gives `JSON.stringify({ mcpServers: { jobak: { url } } }, null, 2)`.
  - `groupTools(tools: AiAssistantTool[]): Array<{ group: McpToolGroup; label: string; tools: AiAssistantTool[] }>`. Groups come in `MCP_TOOL_GROUPS` order, empty ones are dropped, and the labels are "Writing with Jobak's methods", "Your CVs and preferences" and "Jobs".
- Produces: `copyText(text: string, clipboard: Pick<Clipboard, "writeText"> | undefined = globalThis.navigator?.clipboard): Promise<boolean>`, in `lib/copy-text.ts`. It gives `false` when `clipboard` is missing or `writeText` rejects, and never throws.
- Produces: `useMcpAddress(info): string | null`, in `hooks/use-mcp-address.ts`. It uses `useSyncExternalStore`, with `getServerSnapshot = () => null` and the client snapshot `window.location.origin`, then calls `mcpAddress`.

- [ ] **Step 1: Write the failing unit tests**

`connect.test.ts`:
```ts
test("auth on: the server's address, whatever the browser's origin", () => {
    assert.equal(mcpAddress({ serverUrl: "https://jobak.net/api/mcp", signIn: true }, "https://preview.example"), "https://jobak.net/api/mcp");
});
test("auth on without MCP_RESOURCE_URL: no address", () => {
    assert.equal(mcpAddress({ serverUrl: null, signIn: true }, "https://jobak.net"), null);
});
test("local mode on a LAN: the browser's own origin", () => {   // Review Focus 1
    assert.equal(mcpAddress({ serverUrl: null, signIn: false }, "http://192.168.1.5:3000"), "http://192.168.1.5:3000/api/mcp");
});
test("local mode before hydration: no address yet", () => {
    assert.equal(mcpAddress({ serverUrl: null, signIn: false }, null), null);
});
test("the Claude Code command and the Cursor config carry the address", () => {
    assert.equal(claudeCodeCommand("https://x/api/mcp"), "claude mcp add --transport http jobak https://x/api/mcp");
    assert.deepEqual(JSON.parse(cursorConfig("https://x/api/mcp")), { mcpServers: { jobak: { url: "https://x/api/mcp" } } });
});
test("groupTools: fixed group order, labels, empty groups dropped", () => {
    const t = (name: string, group: McpToolGroup) => ({ name, title: name, description: "", readOnly: true, group });
    const groups = groupTools([t("list_job_matches", "jobs"), t("cover_letter_skill", "writing")]);
    assert.deepEqual(groups.map((g) => [g.group, g.label, g.tools.map((x) => x.name)]), [
        ["writing", "Writing with Jobak's methods", ["cover_letter_skill"]],
        ["jobs", "Jobs", ["list_job_matches"]],
    ]);
});
```

`copy-text.test.ts` (Review Focus 5):
- `copyText("x", undefined)` gives `false`;
- a clipboard whose `writeText` rejects gives `false`;
- one that resolves gives `true` and received `"x"`.

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm test`. Expected: both files fail because the `lib/` modules don't exist.

- [ ] **Step 3: Implement `lib/connect.ts`, `lib/copy-text.ts` and `hooks/use-mcp-address.ts`**

- [ ] **Step 4: Run them, expect them to pass**

Run: `pnpm test`. Expected: everything passes.

- [ ] **Step 5: Build the components, the view, the loader, the page and the nav item**

The spec's "The page" section fixes the sections and what they mean. Points the spec leaves open, decided here:

- **The page** is `metadata = { title: "AI assistants" }`. It renders `<AiAssistantsView info={…} />` from `loadAiAssistantsPage()`. When the fetch fails, the loader throws `ApiError.from(result)`, so the dashboard's `error.tsx` shows it, as other loaders do.
- **The view** starts with `<PageHeader title="AI assistants" description="Use Jobak from Claude, ChatGPT, Cursor and other AI assistants." />`, followed by the sections in the spec's order.
- **`server-address.tsx`:**
  - while `useMcpAddress` gives `null` in local mode before hydration, a muted "Working out the address…";
  - with auth on and `serverUrl` `null`, "Not set up on this server yet. The server's MCP_RESOURCE_URL isn't set.";
  - otherwise, the address in a monospace box with a `CopyButton`.
- **`copy-button.tsx`:** calls `copyText`. It shows "Copied" for 2 s, or "Select and copy it" on `false`. The text stays in a selectable `<code>`.
- **`connect-steps.tsx`:** one block per client, in this order:
  1. Claude (web and desktop);
  2. Claude Code;
  3. Cursor;
  4. Other assistants.

  The steps and copy text are the spec's. Commands and config come from `claudeCodeCommand` and `cursorConfig`. When `signIn` is false, the "sign in" wording is left out, and the Claude web and desktop block shows the spec's local-mode note.
- **`tool-list.tsx`:** renders `groupTools(info.tools)`. A tool with `readOnly: false` gets a `Chip` "Can change your data". When `signIn` is true, one line under the list: "Your assistant may also offer Clerk's submit_feedback, which reports a problem with the connection."
- **Shared UI:** reuse `Card` / `Section` / `Chip` / `PageHeader` from `@/frontend/shared/ui`. No `fetch`, and no imports from `src/backend`.

- [ ] **Step 6: Check it in the browser, in local mode**

Run: `AUTH_ENABLED=false pnpm dev`, then open `http://localhost:3000/dashboard/ai-assistants`.

Expected:
- "AI assistants" appears in the sidebar under AI tools;
- the address reads `http://localhost:3000/api/mcp`, and Copy works;
- the Claude Code block shows `claude mcp add --transport http jobak http://localhost:3000/api/mcp`;
- the tool list has three groups, with `bookmark_job` marked;
- there are no console errors and no hydration warning.

Remove `.playwright-mcp/` after a browser check.

- [ ] **Step 7: Run the checks**

Run: `pnpm exec tsc --noEmit`, `pnpm lint` and `pnpm test`. Expected: 0 type errors, 0 lint errors (data-fetching and module-boundary rules included), and every test passing.

- [ ] **Step 8: Commit** (skipped).

---

### Task 4: Docs

**Files:**
- Modify: `docs/technical/features/mcp-server.md`:
  - the four skill tools and their note in "The tools";
  - the page, as the user guide;
  - the endpoint;
  - the Files table, with the new files.
- Modify: `docs/business/19-ai-assistants.md`. The flow starts on the AI assistants page, and the user asks for a cover letter, a review, tailoring or an email.
- Modify: every doc that says "five tools" now says nine (`grep -rn "five tools\|5 tools" docs AGENTS.md`).
- Modify: `docs/technical/operations/testing.md`. Add the `github-skills.ts` helper row.

- [ ] **Step 1: Edit the docs**

- [ ] **Step 2: Rebuild the portal**

Run: `node docs/site/tools/build.mjs`. Expected: "links: all relative links and anchors resolve".

- [ ] **Step 3: Final checks**

Run: `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`, `pnpm test:integration` and `pnpm build`.
Expected: all pass, and the build lists `/dashboard/ai-assistants` and `/api/v1/ai-assistants`.

- [ ] **Step 4: Commit** (skipped).
