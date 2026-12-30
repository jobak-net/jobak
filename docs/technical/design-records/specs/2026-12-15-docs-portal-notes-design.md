# Docs portal: notes, history and dark mode

Date: 2026-12-15 · Status: proposed

## Intent

Make the docs portal (`docs/index.html`) a place to mark up the documentation, not only read it: highlight passages, add comments, edit and remove them, without ever changing the Markdown files. Every action is kept in a history folder at the repository root, `.visualizer-history/`. Add a dark mode, because the light theme is hard to read. Remove the code map.

## Goals

- Highlight a passage in any doc under `docs/`, in one of a few colours.
- Comment on a passage: add, edit, remove.
- Every action is recorded in `.visualizer-history/`; the current notes are the result of replaying it. An action can be undone.
- Notes survive edits to the doc: they attach to the quoted text, not line numbers. A note whose text is gone is shown as detached, never lost.
- Dark mode, with a toggle that remembers the choice and follows the system setting until one is made. Diagrams follow it.
- The code map is removed completely.

## Non-goals

- Editing the Markdown files, or any file outside `.visualizer-history/`.
- Notes on source code.
- Several people annotating at once, accounts, or sync.

## Anti-goals

- A note silently disappearing after a doc changes.
- The server reachable from other machines, or able to write anywhere but `.visualizer-history/`.

## Approaches

1. **A small local server** (chosen). `node docs/site/tools/serve.mjs` serves the portal on `127.0.0.1` and reads and writes `.visualizer-history/`. Works in any browser. Opening `index.html` by double-click still works, read-only, with notes shown from the last build.
2. **Chrome / Edge folder access.** Keeps the double-click, but only in those browsers, and permission is asked again each session.
3. **Notes in the browser, exported on demand.** Notes can be lost before export. Dropped.

Chosen: 1, by the user, for reliability across browsers.

## Design

**Storage.** One append-only file per doc, mirroring its path:
`.visualizer-history/business/05-job-matches.md.jsonl`. Each line is one action:

```json
{"id":"…","at":"2026-12-15T16:20:00Z","type":"add","note":{"kind":"highlight","color":"yellow","quote":"…","prefix":"…","suffix":"…","heading":"rules","comment":"…"}}
{"id":"…","at":"…","type":"edit","target":"<note id>","comment":"…"}
{"id":"…","at":"…","type":"remove","target":"<note id>"}
{"id":"…","at":"…","type":"undo","target":"<action id>"}
```

A comment is a highlight with text. Undo is a new line, so the file only ever grows and reads as a true history. Committed to git (removable from git with one `.gitignore` line, if the notes should stay private).

**Server** (`docs/site/tools/serve.mjs`, Node built-ins only):
- binds `127.0.0.1`, port 4400 by default (`--port`);
- serves `docs/` as static files, and builds `site/data/docs.js` fresh on each request, so a changed doc shows on reload;
- `GET /api/history?doc=<path>` returns the doc's actions; `POST /api/history` appends one;
- accepts only `.md` paths that exist under `docs/`, a known action shape and a size cap; writes only inside `.visualizer-history/`.

**Portal.**
- Select text in a doc → a small bar: Highlight (yellow, green, pink, blue) or Comment.
- Click a highlight → its comment, with Edit and Remove.
- A **Notes** panel beside the doc (where "On this page" is today; that list moves into the panel as a second tab) lists the doc's notes, detached ones flagged, and its **History**: each action, newest first, with Undo.
- A **Notes** view in the top bar lists every note across the docs, linking to each.
- Without the server, editing is off and a line says how to start it; notes come from the last `build.mjs` run, which copies the history into the bundle.
- Notes find their text by quote plus a little context on either side; the heading is a fallback hint.

**Dark mode.** CSS colour variables for both themes; a sun/moon toggle in the top bar; choice in `localStorage`; Mermaid redrawn with its dark theme on toggle.

**Removing the code map.** Delete `site/explorer.html`, `site/data/graph.js`, `site/data/flows.js`, `site/vendor/cytoscape.min.js`, `site/tools/extract-graph.mjs`; drop the tab, the home card and code stats; `build.mjs` only bundles docs and checks links. `technical/system/dependency-graph.md` stays as a dated snapshot of its numbers, with the map links and regenerate steps removed; other docs' links to the map go.

## Left to the builder

Exact colours, icons and layout of the selection bar and panel; the id format; how much context to store around a quote.
