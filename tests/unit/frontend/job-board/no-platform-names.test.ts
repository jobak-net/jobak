import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/**
 * Standing rule (pre-production checklist): public copy never names a
 * third-party job platform; it says "job platforms". The public pages are the
 * job board, the marketing pages and everything under `src/app/(public)`.
 * LinkedIn is allowed as a company's or a candidate's own profile, never as
 * a place jobs come from.
 */
const DIRS = ["src/frontend/modules/job-board", "src/frontend/modules/marketing", "src/app/(public)"];
const PLATFORMS = /\b(Wuzzuf|Bayt|Talent\.com|Indeed|Glassdoor|Workable|Greenhouse|Ashby|Arbeitnow|Remotive|RemoteOK|Naukri|GulfTalent)\b/;
const LINKEDIN_AS_SOURCE = /(collected|gathered|from|via)\b[^"`\n]{0,40}\bLinkedIn\b/i;

function files(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return files(path);
        return /\.tsx?$/.test(entry.name) ? [path] : [];
    });
}

/** The code without its comments, which may name platforms to explain the data. */
function withoutComments(source: string): string {
    return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

test("public pages don't name a job platform", () => {
    const offenders = DIRS.flatMap(files).flatMap((file) => {
        const code = withoutComments(readFileSync(file, "utf8"));
        const hit = code.match(PLATFORMS)?.[0] ?? code.match(LINKEDIN_AS_SOURCE)?.[0];
        return hit ? [`${file}: ${hit}`] : [];
    });
    assert.deepEqual(offenders, []);
});
