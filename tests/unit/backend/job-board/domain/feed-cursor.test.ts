import assert from "node:assert/strict";
import { test } from "node:test";

import { decodeFeedCursor, encodeFeedCursor } from "@/backend/modules/job-board/domain/feed-cursor";

const position = { updatedAt: "2026-12-25T10:00:00.123Z", id: "11111111-1111-4111-8111-111111111111" };
const b64 = (text: string) => Buffer.from(text, "utf8").toString("base64url");

test("a cursor round-trips", () => {
    const cursor = encodeFeedCursor(position);
    assert.match(cursor, /^[A-Za-z0-9_-]+$/, "URL-safe");
    assert.deepEqual(decodeFeedCursor(cursor), position);
});

test("garbage is not a cursor", () => {
    assert.equal(decodeFeedCursor("garbage"), null);
    assert.equal(decodeFeedCursor(""), null);
});

test("base64 of something that isn't JSON is not a cursor", () => {
    assert.equal(decodeFeedCursor(b64("not json")), null);
});

test("JSON missing a field, with a bad date or a bad id is not a cursor", () => {
    assert.equal(decodeFeedCursor(b64(JSON.stringify({ updatedAt: position.updatedAt }))), null);
    assert.equal(decodeFeedCursor(b64(JSON.stringify({ ...position, updatedAt: "yesterday" }))), null);
    assert.equal(decodeFeedCursor(b64(JSON.stringify({ ...position, id: "1; DROP TABLE jobs" }))), null);
});
