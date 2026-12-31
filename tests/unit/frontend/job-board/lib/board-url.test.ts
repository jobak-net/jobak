import assert from "node:assert/strict";
import { test } from "node:test";

import { CLOSED_JOB_HREF, hiddenJobsNote, hrefFor, readBoardView, signInHref } from "@/frontend/modules/job-board/lib/board-url";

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

test("signing in comes back to the same page", () => {
    assert.equal(signInHref("/jobs?q=react&region=remote"), "/login?redirect_url=%2Fjobs%3Fq%3Dreact%26region%3Dremote");
    assert.equal(signInHref("/jobs/frontend-acme-1234"), "/login?redirect_url=%2Fjobs%2Ffrontend-acme-1234");
});

test("the members' jobs note counts what signing in would show", () => {
    assert.equal(hiddenJobsNote(140), "Members have found 140 more jobs.");
    assert.equal(hiddenJobsNote(1), "Members have found 1 more job.");
    assert.equal(hiddenJobsNote(0), null);
});
