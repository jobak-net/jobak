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

/** The endpoint's public URL, e.g. `https://jobak.net/api/mcp`: the audience every token must name. */
export function getMcpResourceUrl(): string {
  const url = process.env.MCP_RESOURCE_URL?.trim();
  if (!url) {
    throw new Error(
      "MCP_RESOURCE_URL is not set. Set it to the MCP endpoint's public URL " +
        "(https://<your-domain>/api/mcp), or set AUTH_ENABLED=false for local mode.",
    );
  }
  return url;
}

export function getMcpAuthOptions() {
  return {
    resourceUrl: getMcpResourceUrl(),
    requiredScopes: [...MCP_REQUIRED_SCOPES],
    // Clerk's MCP analytics: off, so tool calls and user ids stay with us.
    reporting: false,
  } satisfies McpAuthOptions;
}
