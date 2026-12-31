"use client";

import { useRef } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";

import { useNotificationBell } from "../hooks/use-notification-bell";
import { jobLine, newMatchesHeadline } from "../lib/bell-copy";

/**
 * The top bar's bell: jobs matching the member that arrived since they last
 * opened it, and the way to Job matches to score them. The dot shows only
 * when there is something new.
 */
export function NotificationBell() {
    const containerRef = useRef<HTMLDivElement>(null);
    const bell = useNotificationBell(containerRef);
    const notice = bell.shown;

    return (
        <div ref={containerRef} className="relative">
            <button
                type="button"
                onClick={bell.toggle}
                aria-label={bell.dot ? "Notifications: new jobs" : "Notifications"}
                aria-expanded={bell.open}
                aria-haspopup="dialog"
                className="relative flex size-9 items-center justify-center rounded-control text-fg-tertiary transition-colors hover:bg-white/4 hover:text-fg-primary"
            >
                <Bell className="size-[18px]" />
                {bell.dot && <span className="absolute right-2 top-2 size-1.5 rounded-full bg-accent" />}
            </button>

            {bell.open && (
                <div
                    role="dialog"
                    aria-label="Notifications"
                    className="absolute right-0 top-11 z-50 w-80 rounded-card border border-border-standard bg-bg-panel p-4 shadow-2xl"
                >
                    {bell.loading ? (
                        <p className="text-[13px] text-fg-tertiary">Checking for new jobs…</p>
                    ) : bell.failed || !notice ? (
                        <p className="text-[13px] leading-relaxed text-fg-tertiary">
                            Couldn&apos;t check for new jobs just now. Job matches has everything so far.
                        </p>
                    ) : !notice.enabled ? (
                        <>
                            <p className="text-sm font-medium text-fg-primary">Notifications are off</p>
                            <p className="mt-1 text-[13px] leading-relaxed text-fg-tertiary">
                                Turn on New matching jobs to hear about jobs that fit you here.
                            </p>
                            <Link
                                href="/dashboard/settings?tab=notifications"
                                onClick={bell.close}
                                className="mt-3 inline-block text-[13px] font-medium text-accent-text hover:underline"
                            >
                                Open notification settings
                            </Link>
                        </>
                    ) : (
                        <>
                            <p className="text-sm font-medium text-fg-primary">{newMatchesHeadline(notice.count)}</p>
                            {notice.count === 0 ? (
                                <p className="mt-1 text-[13px] leading-relaxed text-fg-tertiary">
                                    Jobs that fit your titles, places and work type show up here as they arrive.
                                </p>
                            ) : (
                                <>
                                    <ul className="mt-3 space-y-2.5">
                                        {notice.latest.map((job) => (
                                            <li key={job.id} className="min-w-0">
                                                <p className="truncate text-[13px] font-medium text-fg-secondary">{job.title}</p>
                                                <p className="truncate text-[12px] text-fg-tertiary">{jobLine(job)}</p>
                                            </li>
                                        ))}
                                    </ul>
                                    {notice.count > notice.latest.length && (
                                        <p className="mt-2.5 text-[12px] text-fg-quaternary">
                                            and {notice.count - notice.latest.length} more
                                        </p>
                                    )}
                                    <Link
                                        href="/dashboard/matches"
                                        onClick={bell.close}
                                        className="mt-3 inline-block text-[13px] font-medium text-accent-text hover:underline"
                                    >
                                        See them in Job matches
                                    </Link>
                                </>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
