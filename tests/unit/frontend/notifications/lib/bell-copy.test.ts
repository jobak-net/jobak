import assert from "node:assert/strict";
import { test } from "node:test";

import { hasNews, jobLine, newMatchesHeadline } from "@/frontend/modules/notifications/lib/bell-copy";
import type { NewMatchesNotice } from "@/shared/contracts/notifications";

const NOTICE: NewMatchesNotice = { enabled: true, count: 3, since: "2026-12-31T08:00:00.000Z", latest: [] };

test("the headline counts jobs that match the member's titles, never calling them strong", () => {
    assert.equal(newMatchesHeadline(0), "Nothing new since you last looked");
    assert.equal(newMatchesHeadline(1), "1 new job matches your titles");
    assert.equal(newMatchesHeadline(12), "12 new jobs match your titles");
});

test("there is news only when switched on and something arrived", () => {
    assert.equal(hasNews(undefined), false);
    assert.equal(hasNews(NOTICE), true);
    assert.equal(hasNews({ ...NOTICE, count: 0 }), false);
    assert.equal(hasNews({ ...NOTICE, enabled: false }), false);
});

test("a job's line is its company, and its place when it names one", () => {
    assert.equal(jobLine({ id: "1", title: "Frontend Engineer", company: "Acme", location: "Dubai" }), "Acme · Dubai");
    assert.equal(jobLine({ id: "1", title: "Frontend Engineer", company: "Acme", location: "" }), "Acme");
});
