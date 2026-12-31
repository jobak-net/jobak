import Link from "next/link";

import { cn } from "@/frontend/shared/lib";

import { Button } from "@/frontend/shared/ui";

/** The notice itself: one line, a link to the details, and OK, in the bottom corner `side` names. */
export function CookieNoticeBar({ onDismiss, side = "left" }: { onDismiss: () => void; side?: "left" | "right" }) {
    return (
        <div
            role="region"
            aria-label="Cookie notice"
            className={cn(
                "fixed inset-x-3 bottom-3 z-40 flex items-center gap-3 rounded-card border border-border-standard bg-bg-panel px-4 py-3 shadow-2xl sm:inset-x-auto sm:bottom-4 sm:max-w-md",
                side === "right" ? "sm:right-4" : "sm:left-4",
            )}
        >
            <p className="text-[13px] leading-snug text-fg-secondary">
                Jobak only uses the cookies it needs: to keep you signed in and to credit a friend who referred you. No tracking.{" "}
                <Link href="/privacy#cookies" className="text-fg-primary underline underline-offset-2">
                    Details
                </Link>
            </p>
            <Button type="button" variant="secondary" size="sm" onClick={onDismiss} className="shrink-0">
                OK
            </Button>
        </div>
    );
}
