import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { createDocsServer } from "./serve.mjs";

let server, base, docsDir, historyDir;

before(async () => {
  const root = mkdtempSync(join(tmpdir(), "docs-serve-"));
  docsDir = join(root, "docs");
  historyDir = join(root, ".visualizer-history");
  mkdirSync(join(docsDir, "business"), { recursive: true });
  mkdirSync(join(docsDir, "site", "data"), { recursive: true });
  writeFileSync(join(docsDir, "README.md"), "# Docs\n");
  writeFileSync(join(docsDir, "business", "01-a.md"), "# 01. A\n\nJobak is free.\n");
  writeFileSync(join(docsDir, "business", "01-a.txt"), "not a doc");
  writeFileSync(join(docsDir, "index.html"), "<!DOCTYPE html><title>portal</title>");
  writeFileSync(join(root, "package.json"), "{}");
  server = createDocsServer({ docsDir, historyDir });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

/** Raw HTTP so a path like /../x reaches the server unnormalised. */
function call(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
    const req = request(base + "/", { method, path, headers: { ...(data ? { "content-type": "application/json" } : {}), ...headers } }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (text += c));
      res.on("end", () => resolve({ status: res.statusCode, text, type: res.headers["content-type"] }));
    });
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}

const action = (extra = {}) => ({
  id: "t-" + Math.random().toString(36).slice(2),
  at: new Date().toISOString(),
  type: "add",
  note: { kind: "highlight", color: "yellow", quote: "Jobak is free", prefix: "", suffix: "", heading: null },
  ...extra,
});

test("POST appends one line to the doc's history file, and GET returns it", async () => {
  const a = action();
  const res = await call("POST", "/api/history", { doc: "business/01-a.md", action: a });
  assert.equal(res.status, 201);
  const lines = readFileSync(join(historyDir, "business", "01-a.md.jsonl"), "utf8").trim().split("\n");
  assert.deepEqual(JSON.parse(lines[lines.length - 1]), a);

  const got = await call("GET", "/api/history?doc=business%2F01-a.md");
  assert.equal(got.status, 200);
  assert.ok(JSON.parse(got.text).some((x) => x.id === a.id));
});

test("POST refuses a doc outside docs/, a doc that doesn't exist, and a file that isn't .md", async () => {
  for (const doc of ["../../.env", "../package.json", "business/nope.md", "business/01-a.txt", "/etc/passwd.md", "..%2Fpackage.json"]) {
    const res = await call("POST", "/api/history", { doc, action: action() });
    assert.equal(res.status, 400, doc);
  }
  assert.equal(existsSync(join(historyDir, "..", ".env.jsonl")), false);
  assert.equal(existsSync(join(historyDir, "business", "nope.md.jsonl")), false);
});

test("POST refuses an invalid action and a body over 64 KB", async () => {
  const bad = await call("POST", "/api/history", { doc: "business/01-a.md", action: { type: "add" } });
  assert.equal(bad.status, 400);
  const huge = await call("POST", "/api/history", { doc: "business/01-a.md", action: action({ pad: "x".repeat(70_000) }) });
  assert.equal(huge.status, 400);
});

test("docs.js is built fresh: a heading added after start is in it", async () => {
  writeFileSync(join(docsDir, "business", "01-a.md"), "# 01. A\n\n## Added later\n\nJobak is free.\n");
  const res = await call("GET", "/site/data/docs.js");
  assert.equal(res.status, 200);
  assert.match(res.text, /Added later/);
  assert.match(res.text, /window\.JOBAK_DOCS/);
});

test("static files are served from docs/ only", async () => {
  assert.equal((await call("GET", "/")).status, 200);
  assert.equal((await call("GET", "/../package.json")).status, 404);
  assert.equal((await call("GET", "/%2e%2e/package.json")).status, 404);
  assert.equal((await call("GET", "/business/01-a.txt")).status, 404);
});

test("status says the portal can edit", async () => {
  const res = await call("GET", "/api/status");
  assert.deepEqual(JSON.parse(res.text), { editable: true });
});

test("requests another site could make are refused: a foreign Host, a foreign Origin, a non-JSON write", async () => {
  const doc = { doc: "business/01-a.md", action: action() };
  assert.equal((await call("POST", "/api/history", doc, { host: "evil.example" })).status, 403);
  assert.equal((await call("POST", "/api/history", doc, { origin: "https://evil.example" })).status, 403);
  assert.equal((await call("POST", "/api/history", JSON.stringify(doc), { "content-type": "text/plain" })).status, 415);
});

test("a history file whose last line has no newline keeps both that action and the next", async () => {
  const first = action();
  mkdirSync(historyDir, { recursive: true });
  writeFileSync(join(historyDir, "README.md.jsonl"), JSON.stringify(first)); // a hand edit saved without a final newline
  const second = action();
  const res = await call("POST", "/api/history", { doc: "README.md", action: second });
  assert.equal(res.status, 201);
  const got = JSON.parse((await call("GET", "/api/history?doc=README.md")).text);
  assert.deepEqual(got.map((a) => a.id), [first.id, second.id]);
});
