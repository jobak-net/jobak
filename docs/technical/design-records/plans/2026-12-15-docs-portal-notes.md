# Docs portal notes, history and dark mode: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Highlights and comments on the docs, kept as an action history in `.visualizer-history/`, served by a local server; a dark mode; the code map removed.

**Architecture:** Pure note logic (replaying actions, finding a quote in text) lives in one classic script, `docs/site/lib/notes.js`, loaded by the portal with `<script src>` and by Node tests with `require`. Bundling and link checking move from `build.mjs` into `bundle.mjs`, used by both `build.mjs` and the new `serve.mjs`. The portal stays one file, `docs/index.html`.

**Tech Stack:** Node built-ins only (`node:http`, `node:fs`, `node:test`), plain browser JS, vendored marked 15 and Mermaid 11.

**Spec:** `docs/technical/design-records/specs/2026-12-15-docs-portal-notes-design.md`

## Global Constraints

- No new npm dependencies.
- The server binds `127.0.0.1` only; default port `4400`, `--port <n>` overrides.
- The server writes only inside `<repo>/.visualizer-history/`; never touches a `.md` file.
- History file for doc `docs/<path>` is `.visualizer-history/<path>.jsonl`, one JSON action per line, append-only.
- Action types: `add`, `edit`, `remove`, `undo`. Highlight colours: `yellow`, `green`, `pink`, `blue`.
- The portal must still open by double-click (file://), read-only.
- Tests: `node --test docs/site/` (files `*.test.mjs`).

## Review Focus

1. **A doc edited after a note was made** (quote moved, or gone): the note re-attaches by quote + context, or shows as detached; never vanishes. Test in Task 2.
2. **A path that escapes `docs/`** (`../../.env`, absolute, `..%2F`) or a non-`.md` doc in an API call: rejected with 400, nothing written. Test in Task 3.
3. **A malformed or oversized line in a history file** (hand-edited, truncated write): skipped, the rest still replays. Test in Task 2.
4. **The same passage highlighted twice, or overlapping highlights:** both render, neither breaks the other's marks. Checked in Task 5's browser check.
5. **Opened by double-click after notes exist:** notes show, editing controls are off, a line says to run the server. Checked in Task 5.

---

### Task 1: Remove the code map; move bundling into `bundle.mjs`

**Files:**
- Delete: `docs/site/explorer.html`, `docs/site/data/graph.js`, `docs/site/data/flows.js`, `docs/site/vendor/cytoscape.min.js`, `docs/site/tools/extract-graph.mjs`
- Create: `docs/site/tools/bundle.mjs`, `docs/site/tools/bundle.test.mjs`
- Modify: `docs/site/tools/build.mjs` (becomes a thin CLI), `docs/index.html` (drop the Code map tab, `#map` route, home code card and code stats), `docs/README.md`, `docs/technical/README.md`, `docs/technical/system/dependency-graph.md` (dated snapshot; remove map links and regenerate steps), any other doc linking `index.html#map`, `AGENTS.md` (Documentation rule)

**Interfaces:**
- Produces:
  - `bundleDocs(docsDir: string, historyDir: string) → { generatedAt: string, docs: Doc[], history: Record<string, Action[]> }` where `Doc = { path, title, area, group, diagrams, text }` (same fields as today) and `history` maps a doc path to its parsed actions (bad lines skipped).
  - `checkLinks(docs: Doc[], docsDir: string) → string[]` (one message per broken link, same format as today).
  - `writeBundle(bundle, outFile: string) → void` (writes `window.JOBAK_DOCS = …;`).
  - `bundleScript(bundle) → string` (the same text, for the server).

- [ ] **Step 1: Write failing tests** in `bundle.test.mjs`, on a temp dir holding `README.md`, `business/01-a.md` (links `../technical/x.md#missing`), `technical/x.md` (`# X` / `## Real`), and `.visualizer-history/business/01-a.md.jsonl` with one valid line and one line `{bad`:
  - `bundleDocs` returns 3 docs, `docs[0].path === "README.md"`, no `code` key;
  - `history["business/01-a.md"].length === 1`;
  - `checkLinks` returns exactly one message containing `no heading #missing`.
- [ ] **Step 2:** `node --test docs/site/` → FAIL (module not found).
- [ ] **Step 3:** Move the walk / sort / headingIds / link-check code from `build.mjs` into `bundle.mjs` behind the signatures above; `build.mjs` = `bundleDocs` → `writeBundle(site/data/docs.js)` → `checkLinks` → exit 1 on broken. No graph step.
- [ ] **Step 4:** Delete the code-map files and references listed above.
- [ ] **Step 5:** `node --test docs/site/` → PASS; `node docs/site/tools/build.mjs` → "all relative links and anchors resolve"; `grep -rn "explorer\|code map\|graph.js\|#map" docs AGENTS.md` → only the dated note in `dependency-graph.md`.

### Task 2: Note logic, `docs/site/lib/notes.js`

**Files:**
- Create: `docs/site/lib/notes.js`, `docs/site/lib/notes.test.mjs`

**Interfaces:**
- Produces (as `window.JobakNotes` in the browser, `module.exports` in Node):
  - `replay(actions: Action[]) → { notes: Note[], log: LogEntry[] }`: `notes` are the live notes in creation order; `log` is every action newest first with `{ action, undone: boolean, summary: string }`. `undo` reverses its target action (an undone `add` hides the note, an undone `remove` restores it, an undone `edit` restores the earlier comment); undoing an `undo` is not allowed (ignored).
  - `makeAction(type, fields) → Action` with `id` (time-based + random) and `at` (ISO).
  - `capture(text: string, start: number, end: number, heading?: string) → { quote, prefix, suffix, heading }`, prefix/suffix 32 characters.
  - `locate(text: string, anchor) → { start, end } | null`: exact quote; if several, the one whose prefix/suffix match best; if none, the quote with whitespace collapsed; else `null`.
  - `isValidAction(a) → boolean`: known type, string `id`/`at`, `add` has `note.kind` in `highlight|comment`, `note.color` in the four colours, non-empty `note.quote` ≤ 2000 chars, `comment` ≤ 5000 chars.

- [ ] **Step 1: Failing tests**:
  - add → edit → remove gives 0 notes; then `undo` of the remove gives 1 note with the edited comment;
  - undo of the edit restores the original comment;
  - `locate` finds a quote that moved 200 characters later in edited text;
  - with the quote appearing twice, `locate` picks the occurrence matching the captured prefix;
  - `locate` returns `null` when the quote is gone;
  - `replay` skips an action failing `isValidAction` and still replays the rest.
- [ ] **Step 2:** `node --test docs/site/` → FAIL.
- [ ] **Step 3:** Implement as a classic script: `(function (root) { … if (typeof module === "object" && module.exports) module.exports = api; else root.JobakNotes = api; })(this);`
- [ ] **Step 4:** `node --test docs/site/` → PASS.

### Task 3: Local server, `docs/site/tools/serve.mjs`

**Files:**
- Create: `docs/site/tools/serve.mjs`, `docs/site/tools/serve.test.mjs`
- Modify: `docs/README.md`, `docs/technical/operations/scripts.md` (how to run it), root `package.json` (`"docs": "node docs/site/tools/serve.mjs"`, `"test:docs": "node --test docs/site/"`)

**Interfaces:**
- Consumes: `bundleDocs`, `bundleScript` (Task 1); `isValidAction` (Task 2).
- Produces:
  - `createDocsServer({ docsDir, historyDir }) → http.Server` (not listening).
  - CLI: `node docs/site/tools/serve.mjs [--port 4400]` listens on `127.0.0.1` and prints `Docs portal: http://127.0.0.1:4400/`.
  - HTTP: `GET /` and static files under `docs/` (`.html .js .css .md .png .svg .json`, others 404); `GET /site/data/docs.js` built fresh per request; `GET /api/status` → `{ editable: true }`; `GET /api/history?doc=<path>` → `Action[]`; `POST /api/history` body `{ doc, action }` → 201 `{ ok: true }` after appending one line.

- [ ] **Step 1: Failing tests** (server on port 0, temp docs + history dirs):
  - POST a valid `add` for `business/01-a.md` → 201, and the `.jsonl` file has one line equal to the action;
  - GET history returns that action;
  - POST with `doc: "../../.env"`, `doc: "business/nope.md"`, `doc: "business/01-a.txt"` → 400, no file created;
  - POST with an invalid action or a body over 64 KB → 400;
  - `GET /site/data/docs.js` contains a heading added to a doc after the server started;
  - `GET /../package.json` → 404.
- [ ] **Step 2:** `node --test docs/site/` → FAIL.
- [ ] **Step 3:** Implement. Resolve a doc with `path.resolve(docsDir, doc)`; accept only if it is inside `docsDir`, ends in `.md` and exists. History dirs created with `mkdir -p`. Writes with `appendFile`, serialised per file.
- [ ] **Step 4:** `node --test docs/site/` → PASS.

### Task 4: Dark mode

**Files:**
- Modify: `docs/index.html`

**Interfaces:**
- Produces: `data-theme="light|dark"` on `<html>`; `localStorage["jobak-docs-theme"]`; until set, follows `prefers-color-scheme`.

- [ ] **Step 1:** Replace hard-coded colours with CSS variables, defined for `:root` (light) and `[data-theme=dark]`; include code blocks, tables, cards, search results, lightbox.
- [ ] **Step 2:** Sun/moon toggle button in the top bar; set the attribute before first paint (inline script in `<head>`).
- [ ] **Step 3:** Mermaid: `theme: "dark"` in dark mode; on toggle, clear drawn diagrams and draw again.
- [ ] **Step 4: Check in the browser** (served, 1440×900): screenshots of a doc and the gallery in both themes; text and diagram labels readable; choice survives reload.

### Task 5: Notes in the portal

**Files:**
- Modify: `docs/index.html`; `docs/site/tools/build.mjs` (unchanged API; bundle already carries `history`)
- Create: `.visualizer-history/README.md` (what the folder is, the line format, that it is safe to delete a file to clear a doc's notes)

**Interfaces:**
- Consumes: `JobakNotes.replay/makeAction/capture/locate` (Task 2); server API (Task 3); `JOBAK_DOCS.history` (Task 1).

- [ ] **Step 1:** Load `site/lib/notes.js`. On start, `GET /api/status`: success → editable; failure (file:// or no server) → read-only, history from `JOBAK_DOCS.history`, and the Notes panel shows "Read-only. Run `pnpm docs` to add notes."
- [ ] **Step 2:** Rendering: after a doc renders, `replay` its actions; for each note `locate` it in the article's text (`textContent` of the article, excluding diagrams) and wrap the range in `<mark class="note c-<color>" data-note="<id>">` (split across element boundaries); unplaced notes are detached.
- [ ] **Step 3:** Selection bar (editable only): on a text selection inside the article, a floating bar with four colour dots and "Comment". Highlight → POST `add` (`kind: "highlight"`). Comment → a small box, Save → POST `add` (`kind: "comment"`). After each POST, re-fetch, replay, re-render marks.
- [ ] **Step 4:** Click a mark → popover with the comment, Edit (POST `edit`) and Remove (POST `remove`).
- [ ] **Step 5:** Right column becomes tabs: **Notes** (this doc's notes, detached ones flagged, click scrolls to the mark), **History** (`log`, newest first, Undo on actions not yet undone → POST `undo`), **On this page** (today's contents list).
- [ ] **Step 6:** Top-bar **Notes** view (`#notes`): every note across the docs, grouped by doc, each linking to `#doc=…&at=…` and flashing its mark.
- [ ] **Step 7: Check in the browser**, served: add a highlight and a comment, edit, remove, undo the remove; reload and see them; see the `.jsonl` lines; overlapping highlights render; detached note after editing the quoted text out of a temp copy; double-click mode (`file://` equivalent: open with the server stopped via a static server) shows notes read-only. Remove `.playwright-mcp/` afterwards.
- [ ] **Step 8:** `node docs/site/tools/build.mjs` passes; `node --test docs/site/` passes.
