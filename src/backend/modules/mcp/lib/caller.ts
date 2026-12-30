import { isClerkAuthInfo } from "@clerk/mcp-tools/server";

import type { PublicUser } from "@/backend/modules/auth/domain/entities/user.entity";
import { UnauthorizedError } from "@/backend/shared/exceptions";

/** What deciding who is calling needs; the defaults are in `../composition.ts`. */
export interface CallerDeps {
  /** `AUTH_ENABLED`: on, the caller is the OAuth token's user; off, the local owner. */
  authEnabled: boolean;
  /** The local owner, in local mode (the auth module's `getCurrentUser`). */
  currentUser(): Promise<PublicUser | null>;
  /** Our user for a Clerk user id the token carries (the auth module's `resolveUser`). */
  resolveUser(externalId: string): Promise<PublicUser | null>;
}

/**
 * The Jobak user a tool call runs as.
 *
 * With auth on, only auth info that Clerk verified counts: `clerkInstrumentHandler`
 * checked the token (signature, audience, scopes) and `isClerkAuthInfo` accepts
 * nothing else, so a forged object is refused. The user id never comes from a
 * tool's input. A token for a user deleted since is unauthorized: the row is
 * not recreated.
 */
export async function resolveCaller(authInfo: unknown, deps: CallerDeps): Promise<PublicUser> {
  if (!deps.authEnabled) {
    const owner = await deps.currentUser();
    if (!owner) throw new UnauthorizedError("No local owner");
    return owner;
  }

  if (!isClerkAuthInfo(authInfo as Parameters<typeof isClerkAuthInfo>[0])) {
    throw new UnauthorizedError("No Clerk-verified token");
  }
  const user = await deps.resolveUser((authInfo as { extra: { userId: string } }).extra.userId);
  if (!user) throw new UnauthorizedError("The token's user no longer exists");
  return user;
}
