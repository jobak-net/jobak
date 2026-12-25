import assert from "node:assert/strict";
import { test } from "node:test";

import { toClerkAuthInfo } from "@clerk/mcp-tools/server";

import type { PublicUser } from "@/backend/modules/auth/domain/entities/user.entity";
import { type CallerDeps, resolveCaller } from "@/backend/modules/mcp/lib/caller";
import { UnauthorizedError } from "@/backend/shared/exceptions";

const OWNER: PublicUser = { id: "u-owner", email: null, fullName: null, createdAt: new Date(0) };
const MEMBER: PublicUser = { id: "u-member", email: "m@example.com", fullName: "Member", createdAt: new Date(0) };

/** Auth info the way clerkInstrumentHandler hands it over: made by Clerk's own toClerkAuthInfo. */
function clerkAuthInfo(userId: string) {
    return toClerkAuthInfo(
        {
            isAuthenticated: true,
            tokenType: "oauth_token",
            id: "oat_1",
            subject: userId,
            userId,
            clientId: "client_1",
            scopes: ["profile"],
            getToken: async () => "token",
        },
        "token",
    );
}

function deps(overrides: Partial<CallerDeps> = {}) {
    const resolved: string[] = [];
    const value: CallerDeps = {
        authEnabled: true,
        currentUser: async () => OWNER,
        resolveUser: async (externalId) => {
            resolved.push(externalId);
            return MEMBER;
        },
        ...overrides,
    };
    return { value, resolved };
}

test("local mode is the current user and ignores the token", async () => {
    const { value, resolved } = deps({ authEnabled: false });
    assert.equal(await resolveCaller(clerkAuthInfo("user_123"), value), OWNER);
    assert.deepEqual(resolved, []);
});

test("local mode with no current user is unauthorized", async () => {
    const { value } = deps({ authEnabled: false, currentUser: async () => null });
    await assert.rejects(resolveCaller(undefined, value), UnauthorizedError);
});

test("Clerk mode without auth info is unauthorized", async () => {
    const { value } = deps();
    await assert.rejects(resolveCaller(undefined, value), UnauthorizedError);
});

test("Clerk mode refuses auth info Clerk didn't make", async () => {
    const { value, resolved } = deps();
    const forged = { token: "t", clientId: "c", scopes: ["profile"], extra: { userId: "user_123", verifiedBy: "clerk" } };
    await assert.rejects(resolveCaller(forged, value), UnauthorizedError);
    assert.deepEqual(resolved, []);
});

test("Clerk mode resolves the token's user id", async () => {
    const { value, resolved } = deps();
    assert.equal(await resolveCaller(clerkAuthInfo("user_123"), value), MEMBER);
    assert.deepEqual(resolved, ["user_123"]);
});

test("a token for a user Clerk no longer knows is unauthorized", async () => {
    const { value } = deps({ resolveUser: async () => null });
    await assert.rejects(resolveCaller(clerkAuthInfo("user_gone"), value), UnauthorizedError);
});
