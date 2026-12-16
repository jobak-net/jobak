#!/usr/bin/env node
/*
 * Builds what docs/index.html (the portal) reads, and checks the docs' links.
 *
 * Usage (from the repo root):  node docs/site/tools/build.mjs
 *
 * 1. Bundles docs/README.md, every .md under docs/business and docs/technical,
 *    and the notes in .visualizer-history/ into docs/site/data/docs.js, so the
 *    portal opens with a double-click and shows the notes (read-only).
 * 2. Checks every relative link in those files: the file must exist and, for a
 *    link to a bundled .md, its #anchor must be one of that file's heading ids
 *    (GitHub's rules, the same function the portal uses). Exits 1 on a broken one.
 *
 * To add or change notes, run the local server instead: node docs/site/tools/serve.mjs
 */
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { bundleDocs, checkLinks, orphanedHistory, writeBundle } from "./bundle.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const DOCS = resolve(HERE, "..", "..");
const HISTORY = resolve(DOCS, "..", ".visualizer-history");
const OUT = join(DOCS, "site", "data", "docs.js");

const bundle = bundleDocs(DOCS, HISTORY);
writeBundle(bundle, OUT);

const diagrams = bundle.docs.reduce((sum, d) => sum + d.diagrams, 0);
const notes = Object.values(bundle.history).reduce((sum, actions) => sum + actions.length, 0);
console.log(
  `docs.js: ${bundle.docs.length} documents, ${diagrams} diagrams, ${notes} note actions → ${relative(process.cwd(), OUT).split("\\").join("/")}`,
);

const orphaned = orphanedHistory(bundle);
if (orphaned.length) {
  console.warn(
    `notes: ${orphaned.length} doc(s) with notes no longer exist (renamed or deleted?). The portal lists them under Notes; ` +
      `move the file in .visualizer-history/ to follow a renamed doc:\n  ` + orphaned.join("\n  "),
  );
}

const broken = checkLinks(bundle.docs, DOCS);
if (broken.length) {
  console.error(`\n${broken.length} broken link(s):\n  ` + broken.join("\n  "));
  process.exit(1);
}
console.log("links: all relative links and anchors resolve");
