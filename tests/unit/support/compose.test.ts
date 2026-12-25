// The test Postgres has a superuser with a known password, so it must only
// be reachable from this machine, never from the local network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

test("compose publishes the test Postgres on localhost only", () => {
    const compose = readFileSync(join(__dirname, "../../../compose.yaml"), "utf8");
    const published = [...compose.matchAll(/^\s*-\s*"([^"]*:5432)"/gm)].map((match) => match[1]);
    assert.deepEqual(published, ["127.0.0.1:54329:5432"]);
});
