import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/**
 * The owner's decision (2026-12-28): when no collected job matches a member's
 * titles yet, the dashboard shows sample jobs and points them at collecting
 * jobs on their own Apify account, the "Find jobs elsewhere" page.
 */
const NOTICE = "src/frontend/modules/job-search/components/no-matches-notice.tsx";
const VIEWS = [
    "src/frontend/modules/dashboard/views/overview-view.tsx",
    "src/frontend/modules/job-search/views/matches-view.tsx",
];

test("the notice links to the job collection page", () => {
    assert.match(readFileSync(NOTICE, "utf8"), /href="\/dashboard\/job-collection"/);
});

test("both views show the notice above sample jobs, not the old copy", () => {
    for (const view of VIEWS) {
        const source = readFileSync(view, "utf8");
        assert.match(source, /\{sample && <NoMatchesNotice\b/, view);
        assert.doesNotMatch(source, /These are sample jobs/, view);
    }
});
