"use client";

import { useGenericMutation } from "@/frontend/shared/api";

import { markNotificationsSeen, NOTIFICATIONS_QUERY_KEY, saveNotificationSettings } from "./notifications.api";

/**
 * Marks the bell's jobs seen. Nothing is invalidated here: the open panel
 * keeps showing what it opened with, and the bell refetches when it closes.
 */
export const useMarkNotificationsSeen = () => useGenericMutation({ mutationFn: markNotificationsSeen });

/** Saves the "New matching jobs" switch; the bell and Settings refetch. */
export const useSaveNotificationSettings = () =>
    useGenericMutation({ mutationFn: saveNotificationSettings, invalidateKeys: [NOTIFICATIONS_QUERY_KEY] });
