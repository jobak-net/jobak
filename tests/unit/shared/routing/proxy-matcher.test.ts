import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/*
 * The proxy's first matcher, read from the source as Next reads it at build
 * time (it must stay a literal there). Importing proxy.ts would start Clerk.
 */
const source = readFileSync("src/proxy.ts", "utf8");
const literal = source.match(/matcher:\s*\[\s*("(?:[^"\\]|\\.)*")/)?.[1];
assert.ok(literal, "the first matcher literal is in src/proxy.ts");
const pattern = new RegExp(`^${JSON.parse(literal)}$`);

test("Sentry's browser reports skip the proxy (sign-in would redirect them)", () => {
  for (const path of ["/monitoring", "/monitoring/", "/sentry-tunnel"]) assert.equal(pattern.test(path), false, path);
});

test("pages and API routes still go through the proxy", () => {
  for (const path of ["/dashboard", "/dashboard/applications", "/api/v1/jobs", "/monitoring-tips"]) assert.equal(pattern.test(path), true, path);
});
