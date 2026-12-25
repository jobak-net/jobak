/**
 * The MCP endpoint and its OAuth metadata with auth on, as deployed: Clerk's
 * keys under the runtime name only (`CLERK_PUBLISHABLE_KEY`), which the app
 * supports because `NEXT_PUBLIC_…` is frozen at build. No network: a request
 * without a token is answered before Clerk is asked anything.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

const RESOURCE = "https://jobak.example/api/mcp";
const METADATA = "https://jobak.example/.well-known/oauth-protected-resource/api/mcp";
// A well-formed test key: "pk_test_" + base64 of the frontend API host and "$".
const PUBLISHABLE_KEY = `pk_test_${Buffer.from("example.clerk.accounts.dev$").toString("base64")}`;

const KEYS = ["AUTH_ENABLED", "MCP_RESOURCE_URL", "CLERK_PUBLISHABLE_KEY", "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"] as const;
const saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

describe("mcp with Clerk", () => {
    before(() => {
        process.env.AUTH_ENABLED = "true";
        process.env.MCP_RESOURCE_URL = RESOURCE;
        process.env.CLERK_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
        process.env.CLERK_SECRET_KEY = "sk_test_not_a_real_key";
        delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    });
    after(() => {
        for (const key of KEYS) {
            if (saved[key] === undefined) delete process.env[key];
            else process.env[key] = saved[key];
        }
    });

    const post = async (method: string, params: object) => {
        const { POST } = await import("@/app/api/mcp/route");
        return POST(
            new Request(RESOURCE, {
                method: "POST",
                headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
                body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
            }),
        );
    };

    test("a tool call without a token is a 401 pointing at the metadata", async () => {
        const response = await post("tools/call", { name: "list_saved_cvs", arguments: {} });
        assert.equal(response.status, 401);
        assert.match(response.headers.get("www-authenticate") ?? "", new RegExp(METADATA.replace(/[./]/g, "\\$&")));
    });

    test("the tool list is open without a token (Clerk's discoverable default), and holds no data", async () => {
        const response = await post("tools/list", {});
        assert.equal(response.status, 200);
    });

    test("the metadata names the resource, the Clerk instance and the profile scope", async () => {
        const { GET } = await import("@/app/.well-known/oauth-protected-resource/api/mcp/route");
        const response = await GET();
        assert.equal(response.status, 200);
        const body = await response.json();
        assert.equal(body.resource, RESOURCE);
        assert.ok(body.authorization_servers.some((url: string) => url.includes("example.clerk.accounts.dev")));
        assert.deepEqual(body.scopes_supported, ["profile"]);
        assert.equal(response.headers.get("access-control-allow-origin"), "*");
    });

    test("in local mode the metadata route is a 404", async () => {
        const { GET } = await import("@/app/.well-known/oauth-protected-resource/api/mcp/route");
        process.env.AUTH_ENABLED = "false";
        try {
            assert.equal((await GET()).status, 404);
        } finally {
            process.env.AUTH_ENABLED = "true";
        }
    });
});
