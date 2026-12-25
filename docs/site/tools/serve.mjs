#!/usr/bin/env node
/*
 * The docs portal, served locally so it can keep notes.
 *
 * Usage (from the repo root):  pnpm docs   or   node docs/site/tools/serve.mjs [--port 4400]
 *
 * - Serves docs/ (the portal and what it loads), on 127.0.0.1 only.
 * - Builds site/data/docs.js fresh on every request, so an edited doc shows on reload.
 * - GET  /api/status                → { editable: true } (the portal turns editing on)
 * - GET  /api/history?doc=<path>    → that doc's actions
 * - POST /api/history {doc, action} → appends one action to .visualizer-history/<doc>.jsonl
 *
 * It never writes anywhere but .visualizer-history/, and never touches a .md file.
 * Requests must come from this machine's own page: the Host must be 127.0.0.1 or
 * localhost, writes must be JSON (which a foreign page can't send without a
 * preflight this server never answers), and a present Origin must match.
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { appendFile, mkdir, open } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { bundleDocs, bundleScript, readHistoryFile } from "./bundle.mjs";

const require = createRequire(import.meta.url);
const { isValidAction } = require("../lib/notes.js");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};
const MAX_BODY = 64 * 1024;
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** True when `full` is strictly inside `dir` (not `dir` itself, not a sibling, not another drive). */
const inside = (dir, full) => {
  const rel = relative(dir, full);
  return rel !== "" && rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel);
};
const toPosix = (p) => p.split(sep).join("/");

export function createDocsServer({ docsDir, historyDir }) {
  docsDir = resolve(docsDir);
  historyDir = resolve(historyDir);
  const writes = new Map(); // history file → its pending write, so appends to one file never interleave

  /** A doc path from the client → its posix path under docs/, or null. Only existing .md files under docs/. */
  function docPath(doc) {
    if (typeof doc !== "string" || !doc || doc.includes("\0") || !doc.endsWith(".md")) return null;
    const full = resolve(docsDir, doc);
    if (!inside(docsDir, full) || !existsSync(full) || !statSync(full).isFile()) return null;
    return toPosix(relative(docsDir, full));
  }

  function historyFile(doc) {
    const full = resolve(historyDir, doc + ".jsonl");
    return inside(historyDir, full) ? full : null;
  }

  function send(res, status, body, type = "application/json; charset=utf-8") {
    res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  }

  function readBody(req) {
    return new Promise((resolveBody) => {
      let size = 0;
      const chunks = [];
      req.on("data", (c) => {
        size += c.length;
        if (size <= MAX_BODY) chunks.push(c);
      });
      req.on("end", () => resolveBody(size > MAX_BODY ? null : Buffer.concat(chunks).toString("utf8")));
      req.on("error", () => resolveBody(null));
    });
  }

  function fromThisMachine(req) {
    const host = String(req.headers.host || "").replace(/:\d+$/, "");
    if (!LOCAL_HOSTS.has(host)) return false;
    const origin = req.headers.origin;
    if (origin && origin !== "null") {
      try {
        if (new URL(origin).host !== req.headers.host) return false;
      } catch {
        return false;
      }
    }
    return true;
  }

  async function endsMidLine(file) {
    let handle;
    try {
      handle = await open(file, "r");
    } catch {
      return false; // no file yet
    }
    try {
      const { size } = await handle.stat();
      if (!size) return false;
      const last = Buffer.alloc(1);
      await handle.read(last, 0, 1, size - 1);
      return last[0] !== 0x0a;
    } finally {
      await handle.close();
    }
  }

  async function append(file, line) {
    const previous = writes.get(file) ?? Promise.resolve();
    const next = previous.then(async () => {
      await mkdir(dirname(file), { recursive: true });
      // A file whose last line lacks its newline (a hand edit, a cut-off write) would
      // glue this action onto it and lose both, so start on a fresh line.
      await appendFile(file, ((await endsMidLine(file)) ? "\n" : "") + line, "utf8");
    });
    writes.set(file, next.catch(() => {}));
    return next;
  }

  async function handle(req, res) {
    if (!fromThisMachine(req)) return send(res, 403, { error: "Only this machine's own page may use the docs server." });
    const url = new URL(req.url, "http://localhost");
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return send(res, 400, { error: "Bad path." });
    }

    if (pathname === "/api/status" && req.method === "GET") return send(res, 200, { editable: true });

    if (pathname === "/api/history") {
      if (req.method === "GET") {
        const doc = docPath(url.searchParams.get("doc"));
        if (!doc) return send(res, 400, { error: "Unknown doc." });
        return send(res, 200, readHistoryFile(historyFile(doc)));
      }
      if (req.method === "POST") {
        if (!String(req.headers["content-type"] || "").startsWith("application/json"))
          return send(res, 415, { error: "Send JSON." });
        const text = await readBody(req);
        if (text === null) return send(res, 400, { error: "The request is too large." });
        let body;
        try {
          body = JSON.parse(text);
        } catch {
          return send(res, 400, { error: "The request isn't JSON." });
        }
        const doc = docPath(body?.doc);
        if (!doc) return send(res, 400, { error: "Unknown doc." });
        if (!isValidAction(body.action)) return send(res, 400, { error: "That isn't a note action." });
        const file = historyFile(doc);
        if (!file) return send(res, 400, { error: "Unknown doc." });
        await append(file, JSON.stringify(body.action) + "\n");
        return send(res, 201, { ok: true });
      }
      return send(res, 405, { error: "Method not allowed." });
    }

    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "Method not allowed." });

    if (pathname === "/site/data/docs.js")
      return send(res, 200, bundleScript(bundleDocs(docsDir, historyDir)), TYPES[".js"]);

    const full = resolve(docsDir, "." + (pathname === "/" ? "/index.html" : pathname));
    const type = TYPES[extname(full).toLowerCase()];
    if (!type || !inside(docsDir, full) || !existsSync(full) || !statSync(full).isFile())
      return send(res, 404, "Not found", "text/plain; charset=utf-8");
    res.writeHead(200, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    if (req.method === "HEAD") return res.end();
    createReadStream(full).pipe(res);
  }

  return createServer((req, res) => {
    handle(req, res).catch((error) => {
      console.error("[docs server]", error);
      if (!res.headersSent) send(res, 500, { error: "Something went wrong; see the terminal." });
      else res.end();
    });
  });
}

// ── Run from the command line ──
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const here = dirname(fileURLToPath(import.meta.url));
  const docsDir = resolve(here, "..", "..");
  const historyDir = resolve(docsDir, "..", ".visualizer-history");
  const at = process.argv.indexOf("--port");
  const port = at > 0 ? Number(process.argv[at + 1]) : 4400;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error("--port must be a number from 1 to 65535");
    process.exit(1);
  }
  const server = createDocsServer({ docsDir, historyDir });
  server.on("error", (error) => {
    console.error(error.code === "EADDRINUSE" ? `Port ${port} is in use. Try --port ${port + 1}.` : error.message);
    process.exit(1);
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`Docs portal: http://127.0.0.1:${port}/`);
    console.log(`Notes are saved in ${join(relative(process.cwd(), historyDir) || ".visualizer-history")}`);
  });
}
