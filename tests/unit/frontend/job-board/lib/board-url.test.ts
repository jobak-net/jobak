import assert from "node:assert/strict";
import { test } from "node:test";

import { CLOSED_JOB_HREF, hrefFor, readBoardView } from "@/frontend/modules/job-board/lib/board-url";

test("an old job link lands on the board with the closed note", () => {
    assert.equal(CLOSED_JOB_HREF, "/jobs?closed=1");
    assert.equal(readBoardView({ closed: "1" }).closed, true);
});

test("the note shows only for closed=1", () => {
    assert.equal(readBoardView({}).closed, false);
    assert.equal(readBoardView({ closed: "yes" }).closed, false);
});

test("moving around the board drops the note", () => {
    assert.ok(!hrefFor({ region: "remote", page: 2 }).includes("closed"));
});
