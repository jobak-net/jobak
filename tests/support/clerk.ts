/**
 * A stand-in for a Clerk instance, for testing the MCP endpoint with auth on
 * and no network:
 *
 *  - `startFakeClerkApi()` serves the instance's signing keys at `/v1/jwks`
 *    (where `@clerk/backend` fetches them from `CLERK_API_URL`) and records
 *    every other request, such as the activity reports `@clerk/mcp-tools`
 *    posts to `/v1/mcp_events`.
 *  - `signToken()` signs a JWT with one of its keys, shaped like the OAuth
 *    access tokens Clerk issues (`typ: at+jwt`) or like a session token.
 *
 * Clerk's own code verifies these tokens (signature, type, expiry, audience):
 * only the keys and the HTTP server are ours.
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";

export const KEY_ID = "ins_test_key";

export interface SigningKey {
    privateKey: KeyObject;
    publicKey: KeyObject;
}

export function newSigningKey(): SigningKey {
    return generateKeyPairSync("rsa", { modulusLength: 3072 });
}

export interface RecordedRequest {
    method: string;
    path: string;
    authorization: string | undefined;
    body: string;
}

export interface FakeClerkApi {
    url: string;
    key: SigningKey;
    requests: RecordedRequest[];
    /** Resolves with the first recorded request that `match` accepts, or rejects after `timeoutMs`. */
    waitFor(match: (request: RecordedRequest) => boolean, timeoutMs?: number): Promise<RecordedRequest>;
    close(): Promise<void>;
}

export async function startFakeClerkApi(): Promise<FakeClerkApi> {
    const key = newSigningKey();
    const jwk = { ...key.publicKey.export({ format: "jwk" }), kid: KEY_ID, alg: "RS256", use: "sig" };
    const requests: RecordedRequest[] = [];

    const server: Server = createServer((req, res) => {
        let body = "";
        req.on("data", (chunk) => (body += chunk));
        req.on("end", () => {
            const path = new URL(req.url ?? "/", "http://localhost").pathname;
            if (req.method === "GET" && path === "/v1/jwks") {
                res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ keys: [jwk] }));
                return;
            }
            requests.push({ method: req.method ?? "", path, authorization: req.headers.authorization, body });
            res.writeHead(200, { "content-type": "application/json" }).end("{}");
        });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;

    return {
        url: `http://127.0.0.1:${port}`,
        key,
        requests,
        async waitFor(match, timeoutMs = 10_000) {
            const deadline = Date.now() + timeoutMs;
            for (;;) {
                const found = requests.find(match);
                if (found) return found;
                if (Date.now() > deadline) throw new Error(`no matching request; got ${requests.map((r) => r.path).join(", ") || "none"}`);
                await new Promise((resolve) => setTimeout(resolve, 50));
            }
        },
        close: () => new Promise((resolve) => server.close(() => resolve())),
    };
}

const base64url = (value: string | Buffer) => Buffer.from(value).toString("base64url");

/** Signs `payload` as an RS256 JWT with `key`, under the header type `typ`. */
export function signToken(key: SigningKey, payload: Record<string, unknown>, typ = "at+jwt"): string {
    const header = base64url(JSON.stringify({ alg: "RS256", typ, kid: KEY_ID }));
    const body = base64url(JSON.stringify(payload));
    const signature = sign("RSA-SHA256", Buffer.from(`${header}.${body}`), key.privateKey);
    return `${header}.${body}.${base64url(signature)}`;
}

const now = () => Math.floor(Date.now() / 1000);

/** The claims of an OAuth access token Clerk issues for `userId`, valid for an hour; `overrides` replace any of them. */
export function oauthClaims(userId: string, audience: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        iss: "https://example.clerk.accounts.dev",
        sub: userId,
        aud: audience,
        client_id: "client_test",
        jti: `oat_${userId}_${Math.random().toString(36).slice(2)}`,
        scope: "profile email",
        iat: now() - 5,
        nbf: now() - 5,
        exp: now() + 3600,
        ...overrides,
    };
}

/** The claims of a Clerk session token (what the web app's cookie holds), for `userId`. */
export function sessionClaims(userId: string): Record<string, unknown> {
    return {
        iss: "https://example.clerk.accounts.dev",
        sub: userId,
        sid: "sess_test",
        azp: "https://jobak.example",
        iat: now() - 5,
        nbf: now() - 5,
        exp: now() + 3600,
    };
}

export const secondsAgo = (seconds: number) => now() - seconds;
