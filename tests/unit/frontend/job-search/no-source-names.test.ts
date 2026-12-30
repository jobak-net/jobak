import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/**
 * The owner's decisions: the dashboard (2026-12-27) and the public job board
 * (2026-12-29) don't name the job platform a listing came from. The
 * dashboard's `Job.source` stays in its API, but no component renders it; the
 * board's contract has no source at all.
 */
const DIRS = ["src/frontend/modules/job-search", "src/frontend/modules/dashboard", "src/frontend/modules/job-board"];

function tsxFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return tsxFiles(path);
        return entry.name.endsWith(".tsx") ? [path] : [];
    });
}

test("no dashboard or job board component shows a job's source", () => {
    const offenders = DIRS.flatMap(tsxFiles).filter((file) => /\bjob\.source\b/.test(readFileSync(file, "utf8")));
    assert.deepEqual(offenders, []);
});
