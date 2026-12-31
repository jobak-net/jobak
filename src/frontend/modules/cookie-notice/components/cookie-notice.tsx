"use client";

import { useSyncExternalStore } from "react";

import { createNoticeStore } from "../lib/notice-store";
import { CookieNoticeBar } from "./cookie-notice-bar";

const store = createNoticeStore(() => (typeof window === "undefined" ? undefined : window.localStorage));

/*
 * The server, and the first client render, count the notice as dismissed, so
 * nothing is drawn until the browser has read its own storage: a returning
 * visitor never sees it flash, and a new one sees it appear once.
 */
const dismissedOnServer = () => true;

/** The cookie notice, until this browser dismisses it. */
export function CookieNotice() {
    const dismissed = useSyncExternalStore(store.subscribe, store.isDismissed, dismissedOnServer);
    if (dismissed) return null;
    return <CookieNoticeBar onDismiss={store.dismiss} />;
}
