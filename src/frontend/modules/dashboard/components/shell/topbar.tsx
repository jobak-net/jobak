"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Menu, Search } from "lucide-react";
import { UserButton } from "@clerk/nextjs";

import { useAuthEnabled } from "@/frontend/shared/providers";
import { cn } from "@/frontend/shared/lib";
import { JobakLogo } from "@/frontend/shared/ui";
import { NotificationBell } from "@/frontend/modules/notifications";

interface TopbarProps {
    onMenuClick: () => void;
    /** For the avatar fallback when there is no Clerk account to show. */
    userInitials: string;
}

/**
 * The bar across the top of every dashboard page: search and account.
 *
 * A near-opaque background, not a backdrop blur: a sticky blur re-blurs
 * whatever scrolls under it on every frame (two thirds of the GPU work while
 * scrolling /dashboard/settings), and over a near-black page at 80% it was
 * barely visible anyway.
 *
 * No page title here — each page's own header carries it, and saying it twice
 * one inch apart was redundant.
 *
 * Search goes to Job matches with the query in the URL, so a result list can be
 * shared and survives a reload. The bell (the notifications module) shows the
 * jobs matching the member that arrived since they last opened it.
 */
export function Topbar({ onMenuClick, userInitials }: TopbarProps) {
    const router = useRouter();
    const authEnabled = useAuthEnabled();
    const [query, setQuery] = useState("");

    function submitSearch(event: React.FormEvent) {
        event.preventDefault();
        const q = query.trim();
        router.push(q ? `/dashboard/matches?q=${encodeURIComponent(q)}` : "/dashboard/matches");
    }

    return (
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border-subtle bg-(--bg-canvas)/95 px-4 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-3">
                <button
                    type="button"
                    onClick={onMenuClick}
                    aria-label="Open menu"
                    className="rounded-control p-1.5 text-fg-tertiary hover:bg-white/4 hover:text-fg-primary md:hidden"
                >
                    <Menu className="size-5" />
                </button>
                <div className="md:hidden">
                    <JobakLogo size="sm" showText href="/dashboard" />
                </div>

                <form onSubmit={submitSearch} role="search" className="relative hidden w-full max-w-md sm:block">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-quaternary" />
                    <input
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search jobs, companies, skills"
                        aria-label="Search jobs"
                        className="h-9 w-full rounded-control border border-border-standard bg-white/2.5 pl-9 pr-3 text-sm text-fg-primary placeholder:text-fg-quaternary transition-colors focus:border-accent/45 focus:outline-none"
                    />
                </form>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">

                <NotificationBell />

                {authEnabled ? (
                    <UserButton />
                ) : (
                    <span
                        title="Sign-in is off on this instance. You are the local owner."
                        className={cn(
                            "flex size-8 items-center justify-center rounded-full bg-accent/15 font-mono text-[11px] font-semibold text-accent-text",
                        )}
                    >
                        {userInitials}
                    </span>
                )}
            </div>
        </header>
    );
}
