import type { PublicUser } from "../../domain/entities/user.entity";
import { toPublicUser } from "../../domain/entities/user.entity";
import type { IdentityProvider } from "../../domain/ports/identity-provider.port";
import type { UserRepository } from "../../domain/ports/user.repository";

/**
 * Our user row for a provider id, creating it the first time.
 *
 * The id comes from whoever already verified it: the browser session
 * (`GetCurrentUserUseCase`) or an MCP OAuth token (the MCP module). Never pass
 * an id taken from a request body.
 *
 * ── Just-in-time provisioning ───────────────────────────────
 * Someone who has just signed up has a provider identity but no row yet. Rather
 * than waiting for the `user.created` webhook — which is asynchronous, can lag,
 * and does not exist at all in local mode — the row is created here on first
 * sight. The webhook then only has to keep it fresh and handle deletion.
 */
export class ResolveUserUseCase {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly users: UserRepository,
  ) {}

  async execute(externalId: string): Promise<PublicUser | null> {
    const existing = await this.users.findByExternalId(externalId);
    if (existing) return toPublicUser(existing);

    /*
     * An id the provider no longer knows — deleted between the token being
     * issued and now. Treated as signed out rather than recreated from
     * nothing, which would resurrect a deleted account.
     */
    const profile = await this.identity.loadIdentity(externalId);
    if (!profile) return null;

    return toPublicUser(await this.users.upsert(profile));
  }
}
