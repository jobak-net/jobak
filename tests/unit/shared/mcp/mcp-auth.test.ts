import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { findMcpResourceUrl, getMcpAuthOptions, getMcpResourceUrl, MCP_REQUIRED_SCOPES } from "@/shared/mcp/mcp-auth";

const saved = process.env.MCP_RESOURCE_URL;
afterEach(() => {
    if (saved === undefined) delete process.env.MCP_RESOURCE_URL;
    else process.env.MCP_RESOURCE_URL = saved;
});

test("names the variable when MCP_RESOURCE_URL is missing", () => {
    delete process.env.MCP_RESOURCE_URL;
    assert.throws(getMcpResourceUrl, /MCP_RESOURCE_URL/);

    process.env.MCP_RESOURCE_URL = "  ";
    assert.throws(getMcpResourceUrl, /MCP_RESOURCE_URL/);
});

test("reads the resource URL, trimmed", () => {
    process.env.MCP_RESOURCE_URL = " https://jobak.net/api/mcp ";
    assert.equal(getMcpResourceUrl(), "https://jobak.net/api/mcp");
});

test("asks for the profile scope and leaves Clerk reporting on (its default)", () => {
    process.env.MCP_RESOURCE_URL = "https://jobak.net/api/mcp";
    const options = getMcpAuthOptions();

    assert.deepEqual([...MCP_REQUIRED_SCOPES], ["profile"]);
    assert.deepEqual(options.requiredScopes, ["profile"]);
    assert.equal(options.resourceUrl, "https://jobak.net/api/mcp");
    assert.ok(!("reporting" in options), "reporting is not turned off");
});

test("findMcpResourceUrl: null when unset or blank, the trimmed URL otherwise", () => {
    delete process.env.MCP_RESOURCE_URL;
    assert.equal(findMcpResourceUrl(), null);

    process.env.MCP_RESOURCE_URL = "  ";
    assert.equal(findMcpResourceUrl(), null);

    process.env.MCP_RESOURCE_URL = " https://jobak.net/api/mcp ";
    assert.equal(findMcpResourceUrl(), "https://jobak.net/api/mcp");
});
