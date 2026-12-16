# .visualizer-history

The notes made in the docs portal (`docs/index.html`): highlights and comments
on the Markdown in `docs/`. The `.md` files themselves are never changed.

Run `pnpm docs` and open the address it prints to add notes. Opened straight
from disk, the portal shows them read-only.

## The files

One file per document that has notes, at the document's path under `docs/`
plus `.jsonl`: notes on `docs/business/12-company-research.md` are in
`business/12-company-research.md.jsonl`.

Each line is one action, appended, never rewritten:

```jsonl
{"id":"m4x2k1-a8f3c2","at":"2026-12-15T18:20:00.000Z","type":"add","note":{"kind":"highlight","color":"yellow","quote":"Steel reads the pages","prefix":"…","suffix":"…","heading":"The flow"}}
{"id":"m4x2l0-b1d9e4","at":"2026-12-15T18:21:00.000Z","type":"edit","target":"m4x2k1-a8f3c2","comment":"Check the cost"}
{"id":"m4x2m3-c7a0f1","at":"2026-12-15T18:22:00.000Z","type":"remove","target":"m4x2k1-a8f3c2"}
{"id":"m4x2n8-d2e5b6","at":"2026-12-15T18:23:00.000Z","type":"undo","target":"m4x2m3-c7a0f1"}
```

- `add` makes a note: `kind` is `highlight` or `comment`, `color` is `yellow`,
  `green`, `pink` or `blue`. `quote` is the text it marks; `prefix` and
  `suffix` are a little of the text around it, so the note finds its place
  again after the document is edited. If the quoted text is gone, the portal
  lists the note as no longer found rather than dropping it.
- `edit` replaces a note's comment.
- `remove` takes a note away.
- `undo` cancels an earlier action, as if it never happened.

A line that isn't a valid action is skipped. To clear every note on a document,
delete its file. When a document is renamed or moved, move its file here to the
same new path; until then its notes are listed in the portal's Notes view under
"Documents that no longer exist", and the build prints a warning.

These files are committed with the repository, so notes are shared. To keep
them to yourself instead, add `.visualizer-history/` to `.gitignore`.
