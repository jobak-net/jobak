import assert from "node:assert/strict";
import { test } from "node:test";

import { z } from "zod";

import { buildAssistantsInfo } from "@/backend/modules/mcp/lib/assistants-info";
import { defineTool } from "@/backend/modules/mcp/tools/tool";

const tools = [
    defineTool({ name: "a_tool", title: "A", description: "First.", input: z.object({}), readOnly: true, group: "writing", run: async () => null }),
    defineTool({ name: "b_tool", title: "B", description: "Second.", input: z.object({ id: z.string() }), readOnly: false, group: "jobs", run: async () => null }),
];

test("auth on: the resource URL and sign-in", () => {
    const info = buildAssistantsInfo({ authEnabled: true, resourceUrl: "https://jobak.net/api/mcp", tools });
    assert.equal(info.serverUrl, "https://jobak.net/api/mcp");
    assert.equal(info.signIn, true);
});

test("auth on without MCP_RESOURCE_URL: null", () => {
    const info = buildAssistantsInfo({ authEnabled: true, resourceUrl: null, tools });
    assert.equal(info.serverUrl, null);
    assert.equal(info.signIn, true);
});

test("local mode: null, no sign-in, even when a resource URL is set", () => {
    const info = buildAssistantsInfo({ authEnabled: false, resourceUrl: "https://x/api/mcp", tools });
    assert.equal(info.serverUrl, null);
    assert.equal(info.signIn, false);
});

test("tools keep their order and group, without input or run", () => {
    const info = buildAssistantsInfo({ authEnabled: false, resourceUrl: null, tools });
    assert.deepEqual(info.tools, [
        { name: "a_tool", title: "A", description: "First.", readOnly: true, group: "writing" },
        { name: "b_tool", title: "B", description: "Second.", readOnly: false, group: "jobs" },
    ]);
});
