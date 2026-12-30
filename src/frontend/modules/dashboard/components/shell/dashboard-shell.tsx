"use client";

import { useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

import { initialsFor, cn } from "@/frontend/shared/lib";
import { ReferralClaim } from "@/frontend/modules/referrals";

import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

const COLLAPSED_KEY = "jobak:sidebar-collapsed";

/*
 * The collapsed flag, read from localStorage through useSyncExternalStore: the
 * server and the first client render see "expanded" (no storage there), then
 * the stored value — the same as reading it in an effect, without setting
 * state inside one.
 */
const collapsedListeners = new Set<() => void>();

function subscribeCollapsed(listener: () => void): () => void {
    collapsedListeners.add(listener);
    return () => collapsedListeners.delete(listener);
}

function readCollapsed(): boolean {
    try {
        return window.localStorage.getItem(COLLAPSED_KEY) === "1";
    } catch {
        return false; // storage unavailable — stay expanded
    }
}

const expandedOnServer = () => false;

/**
 * Who is signed in, as far as the shell shows it. Its own shape, not the
 * backend's user type: the frontend doesn't depend on the backend, and the
 * route passes only these fields to the browser.
 */
export interface ShellUser {
    fullName: string | null;
    email: string | null;
}

/**
 * Sidebar + top bar + content, for every page under /dashboard.
 *
 * The collapsed state is remembered per browser — a convenience, so it lives in
 * localStorage and every access is guarded: private windows and blocked storage
 * just fall back to expanded.
 */
export function DashboardShell({
    user,
    children,
}: {
    user: ShellUser;
    children: React.ReactNode;
}) {
    const userInitials = initialsFor(user.fullName, user.email);
    const pathname = usePathname();
    const storedCollapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, expandedOnServer);
    // Set when storage can't keep the choice, so the click still takes effect.
    const [unsavedCollapsed, setUnsavedCollapsed] = useState<boolean | null>(null);
    const collapsed = unsavedCollapsed ?? storedCollapsed;
    const [mobileOpen, setMobileOpen] = useState(false);

    // A navigation from the drawer should close it: adjusted during render
    // when the path changes, rather than in an effect.
    const [drawerPath, setDrawerPath] = useState(pathname);
    if (drawerPath !== pathname) {
        setDrawerPath(pathname);
        setMobileOpen(false);
    }

    function updateCollapsed(next: boolean) {
        try {
            window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
            setUnsavedCollapsed(null);
        } catch {
            setUnsavedCollapsed(next); // not persisted — fine, but still apply it
        }
        collapsedListeners.forEach((listener) => listener());
    }

    return (
        <div className="min-h-dvh bg-(--bg-canvas)">
            <Sidebar
                collapsed={collapsed}
                onCollapsedChange={updateCollapsed}
                mobileOpen={mobileOpen}
                onMobileClose={() => setMobileOpen(false)}
            />
            <div
                className={cn(
                    "flex min-h-dvh flex-col transition-[margin] duration-300 ease-out",
                    collapsed ? "md:ml-[72px]" : "md:ml-[260px]",
                )}
            >
                <Topbar onMenuClick={() => setMobileOpen(true)} userInitials={userInitials} />
                <ReferralClaim />
                <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
                    {/* Keyed on the path so each page gets the entrance animation. */}
                    <div key={pathname} className="dash-enter mx-auto max-w-[1280px]">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}
