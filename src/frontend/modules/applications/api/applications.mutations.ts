"use client";

import { useGenericMutation } from "@/frontend/shared/api";

import { moveApplication, removeApplication } from "./applications.api";

/**
 * Moves a card, or takes it off the board. Reject with an `ApiError` (shared
 * code and message). Nothing to invalidate: the board is loaded on the server
 * and keeps its own state after that.
 */
export const useMoveApplication = () => useGenericMutation({ mutationFn: moveApplication });

export const useRemoveApplication = () => useGenericMutation({ mutationFn: removeApplication });
