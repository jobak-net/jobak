/**
 * The MCP endpoint and its OAuth metadata with auth on, as deployed: Clerk's
 * keys under the runtime name only (`CLERK_PUBLISHABLE_KEY`), which the app
 * supports because `NEXT_PUBLIC_…` is frozen at build.
 *
 * No network: `CLERK_API_URL` points at a fake Clerk Backend API on 127.0.0.1
 * (tests/support/clerk.ts) that serves the instance's signing keys and
 * records the activity reports. Tokens are signed with those keys and checked
 * by Clerk's own code, so the checks here are the deployed ones: OAuth access
 * tokens only, signed by this instance, unexpired, for exactly this resource.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { useTestDatabase } from "../../support/database";
import { CV_TEXT } from "../../support/fixtures";
import {
    type FakeClerkApi,
    newSigningKey,
    oauthClaims,
    secondsAgo,
    sessionClaims,
    signToken,
    startFakeClerkApi,
} from "../../support/clerk";
import { callTool } from "../../support/mcp";

const RESOURCE = "https://jobak.example/api/mcp";
const METADATA = "https://jobak.example/.well-known/oauth-protected-resource/api/mcp";
const CLERK_FRONTEND_API = "example.clerk.accounts.dev";
// A well-formed test key: "pk_test_" + base64 of the frontend API host and "$".
const PUBLISHABLE_KEY = `pk_test_${Buffer.from(`${CLERK_FRONTEND_API}$`).toString("base64")}`;
const SECRET_KEY = "sk_test_not_a_real_key";

const ALICE = "user_alice";
const BOB = "user_bob";

const KEYS = [
    "AUTH_ENABLED", "MCP_RESOURCE_URL", "CLERK_PUBLISHABLE_KEY", "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY", "CLERK_API_URL",
] as const;
const saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

type Handler = (request: Request) => Promise<Response>;

describe("mcp with Clerk", () => {
    useTestDatabase();

    let clerk: FakeClerkApi;
    let mcp: Handler;
    const cvLabels = new Map<string, string>();

    before(async () => {
        clerk = await startFakeClerkApi();
        process.env.AUTH_ENABLED = "true";
        process.env.MCP_RESOURCE_URL = RESOURCE;
        process.env.CLERK_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
        process.env.CLERK_SECRET_KEY = SECRET_KEY;
        process.env.CLERK_API_URL = clerk.url;
        delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

        // Imported after the variables are set: Clerk reads CLERK_API_URL when it loads.
        ({ POST: mcp } = await import("@/app/api/mcp/route"));
        const { createUser } = await import("../../support/users");
        const { getApplicantModule } = await import("@/backend/modules/applicant");

        // Two people who signed in with Clerk before, each with one CV.
        for (const externalId of [ALICE, BOB]) {
            const id = await createUser(externalId);
            const label = `${externalId}'s CV`;
            await getApplicantModule().saveCv.execute(id, { label, cv: { text: CV_TEXT, source: "text" } });
            cvLabels.set(externalId, label);
        }
    });
    after(async () => {
        await clerk.close();
        for (const key of KEYS) {
            if (saved[key] === undefined) delete process.env[key];
            else process.env[key] = saved[key];
        }
    });

    const raw = (method: string, params: object, token?: string) =>
        mcp(
            new Request(RESOURCE, {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    accept: "application/json, text/event-stream",
                    ...(token ? { authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
            }),
        );
    const listCvs = (token: string) => callTool(mcp, "list_saved_cvs", {}, { url: RESOURCE, token });
    const tokenFor = (userId: string, overrides: Record<string, unknown> = {}) =>
        signToken(clerk.key, oauthClaims(userId, RESOURCE, overrides));

    /** A refused call: 401 (or `status`) with a challenge that points at the metadata. */
    async function assertRefused(token: string | undefined, status = 401) {
        const response = await raw("tools/call", { name: "list_saved_cvs", arguments: {} }, token);
        assert.equal(response.status, status);
        const challenge = response.headers.get("www-authenticate") ?? "";
        assert.match(challenge, /^Bearer /);
        assert.ok(challenge.includes(`resource_metadata="${METADATA}"`), challenge);
        return challenge;
    }

    describe("discovery", () => {
        test("the metadata names the resource, the Clerk instance and the profile scope", async () => {
            const { GET } = await import("@/app/.well-known/oauth-protected-resource/api/mcp/route");
            const response = await GET();
            assert.equal(response.status, 200);
            const body = await response.json();
            assert.equal(body.resource, RESOURCE);
            assert.deepEqual(body.authorization_servers, [`https://${CLERK_FRONTEND_API}`]);
            assert.deepEqual(body.scopes_supported, ["profile"]);
            assert.equal(response.headers.get("access-control-allow-origin"), "*");
        });

        test("the metadata URL is the resource's path under /.well-known/oauth-protected-resource", async () => {
            const url = new URL(RESOURCE);
            assert.equal(METADATA, `${url.origin}/.well-known/oauth-protected-resource${url.pathname}`);
            await assertRefused(undefined);
        });

        test("the tool list is open without a token (Clerk's discoverable default), and holds no data", async () => {
            assert.equal((await raw("tools/list", {})).status, 200);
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

    describe("a signed-in user", () => {
        test("calls a tool with the access token Clerk issued, and gets their own data", async () => {
            const result = await listCvs(tokenFor(ALICE));
            assert.equal(result.refused, false, result.text);
            assert.deepEqual(result.data.cvs.map((cv: { label: string }) => cv.label), [cvLabels.get(ALICE)]);
        });

        test("repeated calls with one token all succeed", async () => {
            const token = tokenFor(ALICE);
            for (let i = 0; i < 5; i++) {
                const result = await listCvs(token);
                assert.equal(result.refused, false, `call ${i + 1}: ${result.text}`);
            }
        });

        test("concurrent calls from two users each get only their own data", async () => {
            const tokens = { [ALICE]: tokenFor(ALICE), [BOB]: tokenFor(BOB) };
            const callers = Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? ALICE : BOB));
            const results = await Promise.all(callers.map((user) => listCvs(tokens[user]!)));
            results.forEach((result, i) => {
                assert.equal(result.refused, false, result.text);
                assert.deepEqual(result.data.cvs.map((cv: { label: string }) => cv.label), [cvLabels.get(callers[i]!)]);
            });
        });

        test("their tool calls are reported to Clerk with the secret key", async () => {
            await listCvs(tokenFor(ALICE));
            const report = await clerk.waitFor((r) => r.path === "/v1/mcp_events" && r.body.includes("list_saved_cvs"));
            assert.equal(report.method, "POST");
            assert.equal(report.authorization, `Bearer ${SECRET_KEY}`);
        });
    });

    describe("a refused token", () => {
        test("none at all", async () => {
            const challenge = await assertRefused(undefined);
            assert.match(challenge, /scope="profile"/);
        });

        test("not a JWT Clerk issued", async () => {
            assert.match(await assertRefused("not-a-real-token"), /error="invalid_token"/);
        });

        test("expired", async () => {
            assert.match(await assertRefused(tokenFor(ALICE, { iat: secondsAgo(7200), nbf: secondsAgo(7200), exp: secondsAgo(3600) })), /error="invalid_token"/);
        });

        test("for another resource", async () => {
            assert.match(await assertRefused(tokenFor(ALICE, { aud: "https://other.example/api/mcp" })), /error="invalid_token"/);
        });

        test("for a resource that only starts like this one", async () => {
            assert.match(await assertRefused(tokenFor(ALICE, { aud: `${RESOURCE}/extra` })), /error="invalid_token"/);
        });

        test("without an audience (Include Audience off in Clerk)", async () => {
            const claims = oauthClaims(ALICE, RESOURCE);
            delete claims.aud;
            assert.match(await assertRefused(signToken(clerk.key, claims)), /error="invalid_token"/);
        });

        test("signed by another Clerk instance's key", async () => {
            const forged = signToken(newSigningKey(), oauthClaims(ALICE, RESOURCE));
            assert.match(await assertRefused(forged), /error="invalid_token"/);
        });

        test("a Clerk session token in place of an OAuth access token", async () => {
            const session = signToken(clerk.key, sessionClaims(ALICE), "JWT");
            assert.match(await assertRefused(session), /error="invalid_token"/);
        });

        test("without the profile scope is a 403 asking for it", async () => {
            const challenge = await assertRefused(tokenFor(ALICE, { scope: "email" }), 403);
            assert.match(challenge, /error="insufficient_scope"/);
            // The challenge lists what the token has plus what it lacks (RFC 6750 §3.1).
            assert.match(challenge, /scope="[^"]*\bprofile\b[^"]*"/);
        });
    });

    test("the AI assistants page's data: this server's address and sign-in, or no address when MCP_RESOURCE_URL is missing", async () => {
        const { aiAssistantsInfo } = await import("@/backend/modules/mcp");

        const configured = aiAssistantsInfo();
        assert.equal(configured.serverUrl, RESOURCE);
        assert.equal(configured.signIn, true);

        delete process.env.MCP_RESOURCE_URL;
        try {
            const missing = aiAssistantsInfo();
            assert.equal(missing.serverUrl, null);
            assert.equal(missing.signIn, true);
            assert.ok(missing.tools.length > 0);
        } finally {
            process.env.MCP_RESOURCE_URL = RESOURCE;
        }
    });
});
