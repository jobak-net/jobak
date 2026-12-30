import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { z } from "zod";

import type { PublicUser } from "@/backend/modules/auth/domain/entities/user.entity";
import { type RunDeps, runTool } from "@/backend/modules/mcp/lib/run-tool";
import { defineTool } from "@/backend/modules/mcp/tools/tool";
import { NotFoundError, TooManyRequestsError } from "@/backend/shared/exceptions";
import { ERROR_MESSAGES } from "@/shared/errors";

const USER: PublicUser = { id: "u-1", email: null, fullName: null, createdAt: new Date(0) };

function tool(run: (user: PublicUser) => Promise<unknown>) {
    return defineTool({
        name: "demo_tool",
        title: "Demo",
        description: "A tool for tests.",
        input: z.object({}),
        readOnly: true,
        group: "profile",
        run: (user) => run(user),
    });
}

function deps(overrides: Partial<RunDeps> = {}) {
    const enforced: [string, string][] = [];
    const value: RunDeps = {
        caller: { authEnabled: false, currentUser: async () => USER, resolveUser: async () => null },
        enforce: async (policy, key) => {
            enforced.push([policy, key]);
            return null;
        },
        ...overrides,
    };
    return { value, enforced };
}

const textOf = (result: { content: Array<{ type: string; text?: string }> }) => result.content[0]?.text ?? "";

test("a result is returned as JSON text", async () => {
    const result = await runTool(tool(async () => ({ jobs: [1, 2] })), {}, undefined, deps().value);
    assert.notEqual(result.isError, true);
    assert.deepEqual(JSON.parse(textOf(result)), { jobs: [1, 2] });
});

test("a Jobak error becomes a tool error with the shared message", async () => {
    const result = await runTool(tool(async () => { throw new NotFoundError("No saved CV with that id"); }), {}, undefined, deps().value);
    assert.equal(result.isError, true);
    assert.match(textOf(result), new RegExp(`^${ERROR_MESSAGES["not-found"]}`));
    assert.match(textOf(result), /No saved CV with that id/);
});

test("an unexpected error says nothing about why", async () => {
    const logged = mock.method(console, "error", () => {});
    try {
        const result = await runTool(tool(async () => { throw new Error("password=secret at /srv/db.ts"); }), {}, undefined, deps().value);
        assert.equal(result.isError, true);
        assert.equal(textOf(result), ERROR_MESSAGES["service-unavailable"]);
        assert.equal(logged.mock.callCount(), 1);
        assert.equal(logged.mock.calls[0]!.arguments[0], "[mcp] demo_tool failed");
    } finally {
        logged.mock.restore();
    }
});

test("an unauthorized caller gets the session message and the tool does not run", async () => {
    let ran = 0;
    const unsigned = deps({ caller: { authEnabled: true, currentUser: async () => USER, resolveUser: async () => USER } });
    const result = await runTool(tool(async () => { ran++; return {}; }), {}, undefined, unsigned.value);
    assert.equal(result.isError, true);
    assert.equal(textOf(result), ERROR_MESSAGES.unauthorized);
    assert.equal(ran, 0);
});

test("over the rate limit, the tool does not run", async () => {
    let ran = 0;
    const limited = deps({ enforce: async () => { throw new TooManyRequestsError(undefined, 30); } });
    const result = await runTool(tool(async () => { ran++; return {}; }), {}, undefined, limited.value);
    assert.equal(result.isError, true);
    assert.match(textOf(result), new RegExp(`^${ERROR_MESSAGES["rate-limited"]}`));
    assert.equal(ran, 0);
});

test("the rate limit counts the caller, not the input", async () => {
    const { value, enforced } = deps();
    await runTool(tool(async () => ({})), {}, undefined, value);
    assert.deepEqual(enforced, [["mcp", "u-1"]]);
});
