"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";

import { afterAuthDestination } from "../lib/after-auth-destination";

/**
 * Moves a signed-in visitor off /login or /register when nothing else does.
 *
 * Clerk's email-link verification finishes in the tab the link opens, and
 * that tab goes on to the app. The tab where the visitor started is signed in
 * too, but Clerk's form there draws nothing for a signed-in visitor and
 * doesn't move, so it sat blank. This waits a moment, so that in the usual
 * same-tab flow Clerk's own redirect goes first, then sends the visitor where
 * Clerk would have.
 */
export function LeaveWhenSignedIn({ afterMs = 1500 }: { afterMs?: number }) {
    const { isLoaded, isSignedIn } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!isLoaded || !isSignedIn) return;
        const timer = window.setTimeout(() => {
            router.replace(afterAuthDestination(window.location.search, window.location.origin));
        }, afterMs);
        return () => window.clearTimeout(timer);
    }, [isLoaded, isSignedIn, router, afterMs]);

    return null;
}
