# Jobak documentation

Everything about Jobak, in two halves:

| Folder | For | Start with |
|---|---|---|
| [`business/`](business/README.md) | anyone who wants to know **what Jobak does**: every flow a job seeker goes through, numbered in the order they meet them, with its rules, costs and known gaps | [01. Product overview](business/01-product-overview.md) |
| [`technical/`](technical/README.md) | engineers: **how it's built**, from the system as a whole down to each feature | [Technical overview](technical/README.md) |

## See it all at once

Open **[`index.html`](index.html)** in a browser. It's a double-click: no server, no install. It holds every document in this folder, renders all the diagrams, and adds:

- **a diagram gallery** of every diagram in the docs, filterable by business or technical;
- **search** across every document;
- **a dark mode** (the sun/moon button), which follows your system until you pick;
- **notes**: highlights and comments on any passage, with their history and undo.

### Adding notes

Notes need the small local server, because a page opened by double-click can't write to disk:

```bash
pnpm docs        # or: node docs/site/tools/serve.mjs [--port 4400]
```

Open the address it prints, select text in any doc, and pick a colour or **Comment**. Every action (add, edit, remove, undo) is appended to `.visualizer-history/` at the repository root, one file per doc; the Markdown is never changed. Opened by double-click, the portal shows the notes from the last build, read-only.

## Layout

```text
docs/
├── index.html              the portal: open it in a browser (or run `pnpm docs` to add notes)
├── README.md               this file
├── business/               numbered business flows, 01–19
├── technical/
│   ├── README.md           system context, numbers, feature index, observations
│   ├── system/             cross-cutting: lifecycle, requests, data, auth, errors, dependencies
│   ├── backend/            architecture, API, auth, proxy, rate limits, AI providers, call chains, database
│   ├── frontend/           architecture, data fetching, design system, onboarding
│   ├── features/           one guide per feature (AI tools, job collection, job pipeline, applications tracker, MCP server)
│   ├── operations/         quick start, scripts, testing, migrations, self-hosting, error tracking, pre-production checklist, repository rules
│   ├── design-records/     specs and plans written before a feature was built
│   └── archive/            superseded documents, kept for history
└── site/                   what the portal runs on: data, vendored libraries, build tools
```

## Keeping it current

After changing code or docs, run from the repository root:

```bash
node docs/site/tools/build.mjs
```

It bundles every Markdown file here, and the notes history, into the portal, and **checks every relative link and `#anchor`**, failing on a broken one.

Conventions:
- **Business flows** keep their numbers. A new flow takes the next free number, and gets a row in [`business/README.md`](business/README.md).
- **Diagrams** are Mermaid code blocks, each preceded by `<!-- diagram: name -->`, which names it in the portal's gallery.
- **Design records:** specs and plans for new work go in `technical/design-records/specs/` and `technical/design-records/plans/`, named `YYYY-MM-DD-topic.md`.
