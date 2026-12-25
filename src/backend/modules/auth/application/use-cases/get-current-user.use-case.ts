import type { PublicUser } from "../../domain/entities/user.entity";
import type { IdentityProvider } from "../../domain/ports/identity-provider.port";
import type { ResolveUserUseCase } from "./resolve-user.use-case";

/**
 * Resolve the request to our user row, creating it the first time.
 *
 * This is the read path behind every "is this request authenticated" question,
 * so the common case is shaped to be cheap: one id read from the provider (no
 * network, with Clerk) and one indexed lookup. Finding or creating the row is
 * `ResolveUserUseCase`, shared with the MCP endpoint, whose id comes from an
 * OAuth token instead of the session.
 *
 * Returns null rather than throwing when nobody is signed in: that is the
 * ordinary state of a public page, not an error.
 */
export class GetCurrentUserUseCase {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly resolveUser: ResolveUserUseCase,
  ) {}

  async execute(): Promise<PublicUser | null> {
    const externalId = await this.identity.currentExternalId();
    if (!externalId) return null;

    return this.resolveUser.execute(externalId);
  }
}
