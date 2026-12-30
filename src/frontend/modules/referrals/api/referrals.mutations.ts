"use client";

import { useGenericMutation } from "@/frontend/shared/api";

import { claimReferral } from "./referrals.api";

/** Claims a pending referral. Rejects with an `ApiError` (shared code and message). */
export const useClaimReferral = () => useGenericMutation({ mutationFn: claimReferral });
