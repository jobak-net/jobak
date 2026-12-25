import type { McpAuthOptions } from "@clerk/mcp-tools/next";

/**
 * How the MCP endpoint (`/api/mcp`) is protected when auth is on: Clerk's MCP
 * OAuth, with the endpoint's own URL as the token audience.
 *
 * Shared by the endpoint (`src/app/api/mcp/route.ts`) and its OAuth metadata
 * (`src/app/.well-known/oauth-protected-resource/api/mcp/route.ts`), which
 * must describe the same resource. Neither is used in local mode
 * (`AUTH_ENABLED=false`), so the variable is read only when asked for.
 * Guide: docs/technical/features/mcp-server.md.
 */

/** What a client must be granted: the user's identity, nothing else. */
export const MCP_REQUIRED_SCOPES = ["profile"] as const;

/** `MCP_RESOURCE_URL`, trimmed, or `null` when it's unset or blank (the AI assistants page shows "not set up"). */
export function findMcpResourceUrl(): string | null {
  return process.env.MCP_RESOURCE_URL?.trim() || null;
}

/** The endpoint's public URL, e.g. `https://jobak.net/api/mcp`: the audience every token must name. */
export function getMcpResourceUrl(): string {
  const url = findMcpResourceUrl();
  if (!url) {
    throw new Error(
      "MCP_RESOURCE_URL is not set. Set it to the MCP endpoint's public URL " +
        "(https://<your-domain>/api/mcp), or set AUTH_ENABLED=false for local mode.",
    );
  }
  return url;
}

/**
 * Clerk's `reporting` is left at its default, on: `clerkInstrumentHandler`
 * reports each tool call and each refused request (with the Clerk user id) to
 * the Clerk instance of `CLERK_SECRET_KEY`, for its MCP dashboard. Add
 * `reporting: false` here to stop that.
 */
export function getMcpAuthOptions() {
  return {
    resourceUrl: getMcpResourceUrl(),
    requiredScopes: [...MCP_REQUIRED_SCOPES],
  } satisfies McpAuthOptions;
}
