/**
 * The contract of `GET /api/v1/referrals`: the signed-in user's referral code
 * and the friends who joined through it. Imports nothing (see
 * `src/shared/README.md`).
 *
 *   200  ReferralInvite
 *   401  { error }   nobody is signed in
 *   404  { error }   sign-in is off on this instance: no accounts, no referrals
 *
 * `referrals` is `null` when the list couldn't be read. The code still comes
 * back, so the page can show the link — the part people come for.
 */

export const REFERRALS_API_PATH = "/api/v1/referrals";

export interface ReferredFriend {
  /** "Omar K." — first name and last initial, or null. Never an email. */
  displayName: string | null;
  /** ISO 8601. */
  joinedAt: string;
}

export interface ReferralInvite {
  code: string;
  referrals: ReferredFriend[] | null;
}

/**
 * The contract of `POST /api/v1/referrals/claim`: hands the referral code the
 * sign-up link left in a cookie to the server, once, on the dashboard.
 *
 *   200  ReferralClaimResult   `claimed: false` when there was no code, or it
 *                              didn't qualify (the cookie is cleared either way)
 *   401  { error }   a code is waiting but nobody is signed in (cookie kept)
 *   404  { error }   sign-in is off on this instance
 */
export const REFERRAL_CLAIM_API_PATH = "/api/v1/referrals/claim";

export interface ReferralClaimResult {
  claimed: boolean;
}
