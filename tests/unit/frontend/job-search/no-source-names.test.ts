import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/**
 * The owner's decision (2026-12-28): the dashboard doesn't name the job
 * platforms a listing came from. `Job.source` stays in the API, but no
 * dashboard component renders it.
 */
const DIRS = ["src/frontend/modules/job-search", "src/frontend/modules/dashboard"];

function tsxFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return tsxFiles(path);
        return entry.name.endsWith(".tsx") ? [path] : [];
    });
}

test("no dashboard component shows a job's source", () => {
    const offenders = DIRS.flatMap(tsxFiles).filter((file) => /\bjob\.source\b/.test(readFileSync(file, "utf8")));
    assert.deepEqual(offenders, []);
});
