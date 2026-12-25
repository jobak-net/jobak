/**
 * GET /api/v1/ai-assistants in local mode: the AI assistants page's data. No
 * address from the server (the page builds it from the browser's), no
 * sign-in, and the same tools as the MCP server's own tools/list.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { POST as mcp } from "@/app/api/mcp/route";
import { GET as getAiAssistants } from "@/app/api/v1/(ai-tools)/ai-assistants/route";
import { AI_ASSISTANTS_API_PATH, MCP_TOOL_GROUPS, type AiAssistantsInfo } from "@/shared/contracts/ai-assistants";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";
import { mcpRequest } from "../../support/mcp";

describe("ai-assistants", () => {
    useTestDatabase();

    test("local mode: no address from the server, no sign-in, and the same tools as tools/list", async () => {
        const res = await call<AiAssistantsInfo>(getAiAssistants, { path: AI_ASSISTANTS_API_PATH });
        assert.equal(res.status, 200);
        assert.equal(res.body.serverUrl, null);
        assert.equal(res.body.signIn, false);

        const listed = await mcpRequest(mcp, "tools/list");
        assert.deepEqual(
            res.body.tools.map((t) => t.name),
            (listed.result.tools as Array<{ name: string }>).map((t) => t.name),
        );
        for (const tool of res.body.tools) assert.ok(MCP_TOOL_GROUPS.includes(tool.group), tool.name);
    });
});
