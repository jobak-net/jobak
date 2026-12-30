import { clientFetch, unwrap } from "@/frontend/shared/api";
import { REFERRAL_CLAIM_API_PATH, type ReferralClaimResult } from "@/shared/contracts/referrals";

/*************** Mutations ***************/

/**
 * Claims the referral the sign-up link left in a cookie:
 * `POST /api/v1/referrals/claim`. Throws an `ApiError` when it fails, and the
 * cookie stays for the next visit to try again.
 */
export async function claimReferral(): Promise<ReferralClaimResult> {
    return unwrap(await clientFetch<ReferralClaimResult>(REFERRAL_CLAIM_API_PATH, { method: "POST" }));
}
