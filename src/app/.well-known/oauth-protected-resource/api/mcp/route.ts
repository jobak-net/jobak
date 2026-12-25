import { generateProtectedResourceMetadata, metadataCorsHandler, metadataCorsHeaders } from "@clerk/mcp-tools/next";

import { clerkPublishableKey, isAuthEnabled } from "@/shared/auth";
import { getMcpResourceUrl, MCP_REQUIRED_SCOPES } from "@/shared/mcp/mcp-auth";

/**
 * /.well-known/oauth-protected-resource/api/mcp — the OAuth metadata (RFC 9728)
 * for the MCP endpoint at /api/mcp: which Clerk instance signs its tokens and
 * which scopes it needs. An MCP client reads it after the endpoint's 401 to
 * start sign-in. Guide: docs/technical/features/mcp-server.md.
 *
 * Built here rather than with Clerk's `protectedResourceMetadataHandler`, which
 * reads only `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (frozen at build): the app's
 * `clerkPublishableKey()` also accepts the runtime `CLERK_PUBLISHABLE_KEY`.
 *
 * In local mode (`AUTH_ENABLED=false`) there is no OAuth to describe: 404.
 */
export const dynamic = "force-dynamic";

export function GET(): Response {
  if (!isAuthEnabled()) return new Response(null, { status: 404 });

  const metadata = generateProtectedResourceMetadata({
    resourceUrl: getMcpResourceUrl(),
    publishableKey: clerkPublishableKey(),
    properties: { scopes_supported: [...MCP_REQUIRED_SCOPES] },
  });
  return Response.json(metadata, {
    headers: { ...metadataCorsHeaders, "Cache-Control": "max-age=3600" },
  });
}

export const OPTIONS = metadataCorsHandler();
