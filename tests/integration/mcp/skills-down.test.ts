/**
 * A skill tool while GitHub is down: the shared "service unavailable" tool
 * error, with no URL in it. Its own file, so its own process and a fresh
 * skills cache.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { POST as mcp } from "@/app/api/mcp/route";
import { ERROR_MESSAGES } from "@/shared/errors";

import { useTestDatabase } from "../../support/database";
import { startGitHubSkillsStub } from "../../support/github-skills";
import { callTool } from "../../support/mcp";

describe("mcp skill tool, GitHub down", () => {
    useTestDatabase();
    let stub: { stop(): void };
    before(() => {
        stub = startGitHubSkillsStub({ "cover-letter": "down" });
    });
    after(() => stub.stop());

    test("is a service-unavailable tool error with no URL", async () => {
        const result = await callTool(mcp, "cover_letter_skill", {});
        assert.equal(result.refused, true);
        // The shared message, then the developer detail, as the REST API sends it (runTool): never a URL.
        assert.ok(result.text.startsWith(ERROR_MESSAGES["service-unavailable"]), result.text);
        assert.ok(!/https?:\/\/|githubusercontent/.test(result.text), result.text);
    });
});
