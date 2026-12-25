/**
 * A skill tool whose skill isn't in the repository (renamed or deleted): the
 * shared "not found" tool error. Its own file, so its own process and a fresh
 * skills cache.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { POST as mcp } from "@/app/api/mcp/route";
import { ERROR_MESSAGES } from "@/shared/errors";

import { useTestDatabase } from "../../support/database";
import { startGitHubSkillsStub } from "../../support/github-skills";
import { callTool } from "../../support/mcp";

describe("mcp skill tool, skill missing", () => {
    useTestDatabase();
    let stub: { stop(): void };
    before(() => {
        stub = startGitHubSkillsStub({ "cover-letter": "missing" });
    });
    after(() => stub.stop());

    test("is a not-found tool error", async () => {
        const result = await callTool(mcp, "cover_letter_skill", {});
        assert.equal(result.refused, true);
        assert.ok(result.text.startsWith(ERROR_MESSAGES["not-found"]), result.text);
    });
});
