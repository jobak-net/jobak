import { createClerkClient } from "@clerk/nextjs/server";

import { getAuthModule, getClerkKeys } from "@/backend/modules/auth/composition";
import { enforceRateLimit } from "@/backend/shared/rate-limit";
import { isAuthEnabled } from "@/shared/auth";

import type { RunDeps } from "./lib/run-tool";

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
 */
export function mcpClerkClient(): ReturnType<typeof createClerkClient> {
  clerk ??= createClerkClient(getClerkKeys());
  return clerk;
}
