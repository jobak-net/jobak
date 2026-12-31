"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { noticeSide, showsNoticeOn } from "../lib/notice-placement";
import { createNoticeStore } from "../lib/notice-store";
import { CookieNoticeBar } from "./cookie-notice-bar";

const store = createNoticeStore(() => (typeof window === "undefined" ? undefined : window.localStorage));

/*
 * The server, and the first client render, count the notice as dismissed, so
 * nothing is drawn until the browser has read its own storage: a returning
 * visitor never sees it flash, and a new one sees it appear once.
 */
const dismissedOnServer = () => true;

/** The cookie notice, until this browser dismisses it (never over onboarding's buttons). */
export function CookieNotice() {
    const pathname = usePathname();
    const dismissed = useSyncExternalStore(store.subscribe, store.isDismissed, dismissedOnServer);
    if (dismissed || !showsNoticeOn(pathname)) return null;
    return <CookieNoticeBar onDismiss={store.dismiss} side={noticeSide(pathname)} />;
}
