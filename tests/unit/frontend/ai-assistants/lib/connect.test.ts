import assert from "node:assert/strict";
import { test } from "node:test";

import { claudeCodeCommand, connectSnippets, cursorConfig, groupTools, mcpAddress } from "@/frontend/modules/ai-assistants/lib/connect";
import type { McpToolGroup } from "@/shared/contracts/ai-assistants";

test("auth on: the server's address, whatever the browser's origin", () => {
    assert.equal(mcpAddress({ serverUrl: "https://jobak.net/api/mcp", signIn: true }, "https://preview.example"), "https://jobak.net/api/mcp");
});

test("auth on without MCP_RESOURCE_URL: no address", () => {
    assert.equal(mcpAddress({ serverUrl: null, signIn: true }, "https://jobak.net"), null);
});

test("local mode on a LAN: the browser's own origin", () => {
    assert.equal(mcpAddress({ serverUrl: null, signIn: false }, "http://192.168.1.5:3000"), "http://192.168.1.5:3000/api/mcp");
});

test("local mode before hydration: no address yet", () => {
    assert.equal(mcpAddress({ serverUrl: null, signIn: false }, null), null);
});

test("the Claude Code command and the Cursor config carry the address", () => {
    assert.equal(claudeCodeCommand("https://x/api/mcp"), "claude mcp add --transport http jobak https://x/api/mcp");
    assert.deepEqual(JSON.parse(cursorConfig("https://x/api/mcp")), { mcpServers: { jobak: { url: "https://x/api/mcp" } } });
});

test("groupTools: fixed group order, labels, empty groups dropped", () => {
    const t = (name: string, group: McpToolGroup) => ({ name, title: name, description: "", readOnly: true, group });
    const groups = groupTools([t("list_job_matches", "jobs"), t("cover_letter_skill", "writing")]);
    assert.deepEqual(
        groups.map((g) => [g.group, g.label, g.tools.map((x) => x.name)]),
        [
            ["writing", "Writing with Jobak's methods", ["cover_letter_skill"]],
            ["jobs", "Jobs", ["list_job_matches"]],
        ],
    );
});

test("no address: no commands to copy, never a placeholder in a shell line", () => {
    assert.equal(connectSnippets(null), null);
});

test("with an address: the Claude Code command and the Cursor config, ready to copy", () => {
    assert.deepEqual(connectSnippets("https://x/api/mcp"), {
        claudeCode: "claude mcp add --transport http jobak https://x/api/mcp",
        cursor: cursorConfig("https://x/api/mcp"),
    });
});
