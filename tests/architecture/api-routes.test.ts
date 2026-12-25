import assert from "node:assert/strict";
import { test } from "node:test";

import { type Exception, isTest, listSources, report } from "./lib/source";
import { checkApiRoutes } from "./rules/api-routes";

const GUIDE = "docs/technical/backend/api.md";
const EXCEPTIONS: Exception[] = [
    {
        file: "src/app/api/[[...slug]]/route.ts",
        reason: "the catch-all JSON 404 for unknown /api paths: no auth, input or module to run",
    },
    {
        file: "src/app/api/mcp/route.ts",
        reason: "the MCP endpoint: mcp-handler parses and validates JSON-RPC, Clerk's clerkInstrumentHandler checks the OAuth token, and each tool runs through runTool (caller, rate limit, errors)",
    },
];

test("catches a broken fixture", () => {
    const violations = checkApiRoutes([
        {
            path: "src/app/api/v1/(billing)/invoices/route.ts",
            text: `
                import { auth } from "@clerk/nextjs/server";
                export async function GET(request: Request) {
                    try { return Response.json(await request.json()); } catch { return new Response(null); }
                }
                export const POST = withMiddlewares({ label: "x", auth: "required" }, async () => ({}));
            `,
        },
    ]);
    // the @clerk import, GET not wrapped, the try, request.json()
    assert.equal(violations.length, 4);
});

test("the codebase follows it", () => {
    const routes = listSources("src/app/api", (path) => path.endsWith("/route.ts") && !isTest(path));
    assert.deepEqual(report("api-routes", GUIDE, checkApiRoutes(routes), EXCEPTIONS), []);
});
