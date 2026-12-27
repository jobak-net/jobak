import assert from "node:assert/strict";
import { test } from "node:test";

import { type Exception, listSources, report } from "./lib/source";
import { checkRouteAuth } from "./rules/route-auth";

const GUIDE = "docs/technical/backend/api.md";

/** Routes that may be called without signing in, and why. Anything else must say `auth: "required"`. */
const PUBLIC_ROUTES: Exception[] = [
    { file: "src/app/api/v1/(public)/feedback/route.ts", method: "POST", reason: "optional: anyone may send feedback; a signed-in sender is attributed" },
    { file: "src/app/api/v1/(account)/referrals/claim/route.ts", method: "POST", reason: "optional: reads the referral cookie first; answers 401 itself when there is a code to claim" },
    { file: "src/app/api/v1/(public)/job-board/route.ts", method: "GET", reason: "the public job board" },
    { file: "src/app/api/v1/(public)/job-board/[slug]/route.ts", method: "GET", reason: "a public job page" },
    { file: "src/app/api/v1/(public)/talent/route.ts", method: "GET", reason: "the opt-in public talent directory" },
    { file: "src/app/api/v1/(public)/jobs/feed/route.ts", method: "GET", reason: "the jobs feed self-hosted installs import; 404 unless JOBS_FEED_ENABLED" },
    { file: "src/app/api/v1/(jobs)/job-fields/route.ts", method: "GET", reason: "the same catalogue for everyone (the first onboarding question)" },
    { file: "src/app/api/v1/(account)/me/route.ts", method: "GET", reason: "does its own lookup through the account module and answers 401" },
    { file: "src/app/api/v1/(integrations)/webhooks/clerk/route.ts", method: "POST", reason: "called by Clerk, not a user; the signature is checked" },
];

test("catches a broken fixture", () => {
    const violations = checkRouteAuth([
        {
            path: "src/app/api/v1/(billing)/invoices/route.ts",
            text: `
                export const GET = withMiddlewares({ label: "invoices.list" }, async () => []);
                export const POST = withMiddlewares({ label: "invoices.add", auth: "none" }, async () => ({}));
                export const PUT = withMiddlewares({ label: "invoices.edit", auth: "required" }, async () => ({}));
            `,
        },
    ]);
    // GET states no auth; POST is public without being listed
    assert.equal(violations.length, 2);
});

test("a public route's exception covers only the method it names", () => {
    const path = "src/app/api/v1/(public)/board/route.ts";
    const violations = checkRouteAuth([
        {
            path,
            text: `
                export const GET = withMiddlewares({ label: "board.list", auth: "none" }, async () => []);
                export const DELETE = withMiddlewares({ label: "board.delete", auth: "none" }, async () => ({}));
            `,
        },
    ]);
    const lines = report("route-auth", GUIDE, violations, [{ file: path, method: "GET", reason: "the public board" }]);
    assert.equal(lines.length, 1);
    assert.match(lines[0]!, /DELETE/);
});

test("every public route names its method", () => {
    assert.deepEqual(PUBLIC_ROUTES.filter((route) => !route.method).map((route) => route.file), []);
});

test("the codebase follows it", () => {
    const routes = listSources("src/app/api", (path) => path.endsWith("/route.ts"));
    const violations = checkRouteAuth(routes);
    // A missing `auth` is never excused, not even on a public route: the list only allows public ones.
    const unstated = violations.filter((violation) => violation.message.startsWith("states no"));
    const publicRoutes = violations.filter((violation) => !unstated.includes(violation));
    assert.deepEqual(
        [...report("route-auth", GUIDE, unstated, []), ...report("route-auth", GUIDE, publicRoutes, PUBLIC_ROUTES)],
        [],
    );
});
