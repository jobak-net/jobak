import assert from "node:assert/strict";
import { test } from "node:test";

import nextConfig from "../../next.config";

test("the old AI assistants page sends visitors to the MCP page, for good", async () => {
    const redirects = (await nextConfig.redirects?.()) ?? [];
    assert.deepEqual(
        redirects.find((r) => r.source === "/dashboard/ai-assistants"),
        { source: "/dashboard/ai-assistants", destination: "/dashboard/mcp", permanent: true },
    );
});
