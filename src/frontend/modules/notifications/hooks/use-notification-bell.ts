"use client";

import { useEffect, useState, type RefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";

import type { NewMatchesNotice } from "@/shared/contracts/notifications";

import { NOTIFICATIONS_QUERY_KEY } from "../api/notifications.api";
import { useMarkNotificationsSeen } from "../api/notifications.mutations";
import { useNotifications } from "../api/notifications.queries";
import { hasNews } from "../lib/bell-copy";

/**
 * The bell's state. Opening it with news marks that news seen, but the panel
 * keeps showing what it opened with (a snapshot) until it closes; closing
 * refetches, so the dot follows the fresh answer. `containerRef` wraps the
 * button and panel: a click outside it closes the panel.
 */
export function useNotificationBell(containerRef: RefObject<HTMLDivElement | null>) {
    const queryClient = useQueryClient();
    const notifications = useNotifications();
    const markSeen = useMarkNotificationsSeen();
    const [open, setOpen] = useState(false);
    const [snapshot, setSnapshot] = useState<NewMatchesNotice | undefined>(undefined);

    const current = notifications.data?.newMatches;

    function openPanel() {
        setSnapshot(current);
        setOpen(true);
        if (hasNews(current)) markSeen.mutate();
    }

    function close() {
        if (!open) return;
        setOpen(false);
        setSnapshot(undefined);
        void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    }

    function toggle() {
        if (open) close();
        else openPanel();
    }

    // Escape and a click outside close it.
    useEffect(() => {
        if (!open) return;
        function onKey(event: KeyboardEvent) {
            if (event.key === "Escape") close();
        }
        function onPointer(event: PointerEvent) {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) close();
        }
        document.addEventListener("keydown", onKey);
        document.addEventListener("pointerdown", onPointer);
        return () => {
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("pointerdown", onPointer);
        };
        // close() only reads `open`, which this effect is keyed on.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    return {
        open,
        toggle,
        close,
        /** What the panel shows: the snapshot while open. */
        shown: open ? (snapshot ?? current) : current,
        loading: notifications.isPending,
        failed: notifications.isError,
        /** The dot: news, and the panel isn't showing it already. */
        dot: !open && hasNews(current),
    };
}
