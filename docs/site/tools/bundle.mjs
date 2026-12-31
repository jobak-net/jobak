/*
 * What the docs portal (docs/index.html) reads, built from the Markdown:
 * every doc, plus the notes history kept in .visualizer-history/. Used by
 * build.mjs (writes docs/site/data/docs.js) and serve.mjs (serves it fresh).
 *
 * A <script src> works from file://, where fetch() of a .md file doesn't,
 * which is why the bundle is a script and not JSON: the portal still opens
 * with a double-click.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, posix, relative, resolve, sep } from "node:path";

const toPosix = (p) => p.split(sep).join("/");

function walk(dir, ext) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full, ext) : name.endsWith(ext) ? [full] : [];
  });
}

/** README first in each folder, then the rest by name (business flows are numbered, so that is their order). */
function byReadingOrder(a, b) {
  const key = (p) => p.replace(/README\.md$/, "\0");
  return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;
}

/** Lines outside fenced code blocks, with their line numbers. */
function proseLines(text) {
  const out = [];
  let fence = null;
  text.split(/\r?\n/).forEach((line, i) => {
    const m = line.match(/^\s*(```+|~~~+)/);
    if (m) {
      if (!fence) fence = m[1];
      else if (m[1].startsWith(fence[0]) && m[1].length >= fence.length) fence = null;
      return;
    }
    if (!fence) out.push({ line, n: i + 1 });
  });
  return out;
}

/**
 * GitHub's heading id: the heading's text, lower-cased, with everything but
 * letters, digits, spaces, hyphens and underscores removed, and spaces as
 * hyphens. A repeated id gets -1, -2… index.html has the same headingText() and
 * slug(): heading-text.test.mjs runs both.
 */
export function headingText(raw) {
  let text = raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

  let prev;
  do {
    prev = text;
    text = text.replace(/<[^<>]*>/g, "");
  } while (text !== prev);

  return text
    .replace(/[<>]/g, "") // remove any bracket left after iterative tag stripping
    .replace(/[`*]/g, "")
    .trim();
}
function slug(text) {
  return headingText(text).toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
}
function headingIds(text) {
  const seen = new Map();
  const ids = new Set();
  for (const { line } of proseLines(text)) {
    const m = line.match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
    if (!m) continue;
    const base = slug(m[1]);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    ids.add(count ? `${base}-${count}` : base);
  }
  return ids;
}

function sectionOf(path) {
  const parts = path.split("/");
  if (parts.length === 1) return { area: "home", group: "" };
  return { area: parts[0], group: parts.length > 2 ? parts.slice(1, -1).join("/") : "" };
}

/** One doc's actions: one JSON object per line. A line that isn't JSON (a truncated write, a bad hand edit) is skipped. */
export function readHistoryFile(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split(/\r?\n/)
    .flatMap((line) => {
      if (!line.trim()) return [];
      try {
        const action = JSON.parse(line);
        return action && typeof action === "object" && !Array.isArray(action) ? [action] : [];
      } catch {
        return [];
      }
    });
}

/** Every doc under docsDir (README.md, business/, technical/), and the history for each from historyDir. */
export function bundleDocs(docsDir, historyDir) {
  const files = [join(docsDir, "README.md"), ...walk(join(docsDir, "business"), ".md"), ...walk(join(docsDir, "technical"), ".md")]
    .filter((full) => existsSync(full))
    .map((full) => toPosix(relative(docsDir, full)))
    .sort(byReadingOrder);

  const docs = files.map((path) => {
    const text = readFileSync(join(docsDir, path), "utf8").replace(/\r\n/g, "\n");
    const h1 = proseLines(text).find(({ line }) => /^#\s+/.test(line));
    const title = h1 ? headingText(h1.line.replace(/^#\s+/, "")) : posix.basename(path, ".md");
    const diagrams = (text.match(/^```mermaid\s*$/gm) ?? []).length;
    return { path, title, ...sectionOf(path), diagrams, text };
  });

  const history = {};
  for (const file of walk(historyDir, ".md.jsonl")) {
    const doc = toPosix(relative(historyDir, file)).replace(/\.jsonl$/, "");
    const actions = readHistoryFile(file);
    if (actions.length) history[doc] = actions;
  }

  return { generatedAt: new Date().toISOString(), docs, history };
}

/** Docs that have notes but no longer exist (renamed, moved, deleted): their notes stay, shown apart. */
export function orphanedHistory(bundle) {
  const paths = new Set(bundle.docs.map((d) => d.path));
  return Object.keys(bundle.history).filter((path) => !paths.has(path)).sort();
}

/** Every broken relative link in the docs: a missing file, or an #anchor that isn't one of the target's headings. */
export function checkLinks(docs, docsDir) {
  const idsByPath = new Map(docs.map((d) => [d.path, headingIds(d.text)]));
  const broken = [];
  const LINK = /!?\[(?:[^\]\\]|\\.)*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

  for (const doc of docs) {
    for (const { line, n } of proseLines(doc.text)) {
      const code = line.replace(/`[^`]*`/g, (m) => " ".repeat(m.length)); // links inside inline code aren't links
      for (const m of code.matchAll(LINK)) {
        const href = m[1];
        if (/^[a-z][a-z0-9+.-]*:/i.test(href)) continue; // http:, mailto:, …
        const [rawPath, anchor] = href.split("#");
        const path = decodeURIComponent(rawPath);
        const target = path ? posix.normalize(posix.join(posix.dirname(doc.path), path)) : doc.path;
        const where = `${doc.path}:${n}`;
        if (target.startsWith("../")) {
          // Outside docs/: a source file or the repo's own README.
          if (!existsSync(resolve(docsDir, target))) broken.push(`${where}  ${href}  (no such file)`);
          continue;
        }
        if (idsByPath.has(target)) {
          if (anchor && !idsByPath.get(target).has(decodeURIComponent(anchor)))
            broken.push(`${where}  ${href}  (no heading #${anchor} in ${target})`);
          continue;
        }
        if (!existsSync(join(docsDir, target))) broken.push(`${where}  ${href}  (no such file)`);
      }
    }
  }
  return broken;
}

/** The bundle as the script the portal loads. `<` is escaped so no doc text can close the script tag early. */
export function bundleScript(bundle) {
  return (
    "/* Generated by docs/site/tools/build.mjs (or served by serve.mjs). Do not edit: edit the .md files. */\n" +
    `window.JOBAK_DOCS = ${JSON.stringify(bundle).replace(/</g, "\\u003c")};\n`
  );
}

export function writeBundle(bundle, outFile) {
  writeFileSync(outFile, bundleScript(bundle));
}
