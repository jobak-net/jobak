import { strict as assert } from "node:assert";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { bundleDocs, bundleScript, checkLinks, orphanedHistory } from "./bundle.mjs";

/** A docs folder with three docs, one broken anchor, and a history file with one good and one bad line. */
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "docs-bundle-"));
  const docs = join(root, "docs");
  const history = join(root, ".visualizer-history");
  mkdirSync(join(docs, "business"), { recursive: true });
  mkdirSync(join(docs, "technical"), { recursive: true });
  mkdirSync(join(history, "business"), { recursive: true });
  writeFileSync(join(docs, "README.md"), "# Docs\n\nSee [a](business/01-a.md).\n");
  writeFileSync(join(docs, "business", "01-a.md"), "# 01. A\n\nSee [x](../technical/x.md#missing).\n");
  writeFileSync(join(docs, "technical", "x.md"), "# X\n\n## Real\n\nText.\n");
  const good = { id: "a1", at: "2026-12-15T10:00:00.000Z", type: "add", note: { kind: "highlight", color: "yellow", quote: "See" } };
  writeFileSync(join(history, "business", "01-a.md.jsonl"), JSON.stringify(good) + "\n{bad\n");
  return { docs, history };
}

test("bundleDocs reads every doc, README first, with no code-map data", () => {
  const { docs, history } = fixture();
  const bundle = bundleDocs(docs, history);
  assert.equal(bundle.docs.length, 3);
  assert.equal(bundle.docs[0].path, "README.md");
  assert.equal("code" in bundle, false);
  assert.equal(bundle.docs.find((d) => d.path === "technical/x.md").title, "X");
});

test("bundleDocs carries each doc's history, skipping lines that aren't JSON", () => {
  const { docs, history } = fixture();
  const bundle = bundleDocs(docs, history);
  assert.equal(bundle.history["business/01-a.md"].length, 1);
  assert.equal(bundle.history["business/01-a.md"][0].id, "a1");
});

test("checkLinks reports a link to a heading that doesn't exist", () => {
  const { docs, history } = fixture();
  const broken = checkLinks(bundleDocs(docs, history).docs, docs);
  assert.equal(broken.length, 1);
  assert.match(broken[0], /no heading #missing/);
});

test("bundleScript is a script that sets window.JOBAK_DOCS", () => {
  const { docs, history } = fixture();
  const window = {};
  new Function("window", bundleScript(bundleDocs(docs, history)))(window);
  assert.equal(window.JOBAK_DOCS.docs.length, 3);
});

test("orphanedHistory names the history kept for a doc that no longer exists, so its notes aren't lost", () => {
  const { docs, history } = fixture();
  mkdirSync(join(history, "business"), { recursive: true });
  const note = { id: "o1", at: "2026-12-15T10:00:00.000Z", type: "add", note: { kind: "comment", color: "pink", quote: "Old text", comment: "Still here" } };
  writeFileSync(join(history, "business", "02-renamed.md.jsonl"), JSON.stringify(note) + "\n");
  const bundle = bundleDocs(docs, history);
  assert.equal(bundle.history["business/02-renamed.md"][0].id, "o1");
  assert.deepEqual(orphanedHistory(bundle), ["business/02-renamed.md"]);
});
