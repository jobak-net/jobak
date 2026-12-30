import { createClerkClient } from "@clerk/nextjs/server";

import { getAuthModule, getClerkKeys } from "@/backend/modules/auth/composition";
import { enforceRateLimit } from "@/backend/shared/rate-limit";
import { isAuthEnabled } from "@/shared/auth";
import type { AiAssistantsInfo } from "@/shared/contracts/ai-assistants";
import { findMcpResourceUrl } from "@/shared/mcp/mcp-auth";

import { buildAssistantsInfo } from "./lib/assistants-info";
import type { RunDeps } from "./lib/run-tool";
import { JOBAK_TOOLS } from "./tools";
import type { JobakTool } from "./tools/tool";

/** What a tool call needs in the running app: the auth module, the auth switch and the rate limiter. */
export function defaultRunDeps(): RunDeps {
  return {
    caller: {
      authEnabled: isAuthEnabled(),
      currentUser: () => getAuthModule().getCurrentUser.execute(),
      resolveUser: (externalId) => getAuthModule().resolveUser.execute(externalId),
    },
    enforce: (policy, key) => enforceRateLimit(policy, key),
  };
}

let clerk: ReturnType<typeof createClerkClient> | undefined;

/**
 * The Clerk client that verifies MCP OAuth tokens, from the app's own keys:
 * `CLERK_PUBLISHABLE_KEY` or `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, and
 * `CLERK_SECRET_KEY`. Passed to `clerkInstrumentHandler` as `clerkClient`.
 * Built on first use, so local mode never needs the keys.
 *
 * `CLERK_API_URL`, when set, is read here too, at the same moment: Clerk's
 * own default fixes it when the package first loads, while
 * `clerkInstrumentHandler` reads it on every request for its reports, and
 * both must reach the same Clerk API. Unset, Clerk's API is used, as before.
 */
export function mcpClerkClient(): ReturnType<typeof createClerkClient> {
  const apiUrl = process.env.CLERK_API_URL?.trim();
  clerk ??= createClerkClient({ ...getClerkKeys(), ...(apiUrl ? { apiUrl } : {}) });
  return clerk;
}

/** `GET /api/v1/ai-assistants`: the AI assistants page's data, for this server's auth mode. */
export function aiAssistantsInfo(): AiAssistantsInfo {
  return buildAssistantsInfo({
    authEnabled: isAuthEnabled(),
    resourceUrl: findMcpResourceUrl(),
    tools: JOBAK_TOOLS as readonly JobakTool[],
  });
}
