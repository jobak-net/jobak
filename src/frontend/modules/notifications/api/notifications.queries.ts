"use client";

import { useGenericQuery } from "@/frontend/shared/api";

import { fetchNotifications, NOTIFICATIONS_QUERY_KEY } from "./notifications.api";

/** Jobs arrive all day; the bell checks every five minutes and whenever the tab comes back into view. */
const REFETCH_EVERY_MS = 5 * 60 * 1000;

/** What the bell shows, shared with Settings → Notifications (same key). */
export function useNotifications() {
    return useGenericQuery(NOTIFICATIONS_QUERY_KEY, fetchNotifications, {
        refetchInterval: REFETCH_EVERY_MS,
        refetchOnWindowFocus: true,
    });
}
