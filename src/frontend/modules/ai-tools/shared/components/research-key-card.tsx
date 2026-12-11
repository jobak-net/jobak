import Link from "next/link";
import { Globe } from "lucide-react";

import { STEEL_SETTINGS_HREF } from "@/shared/routes";

/** Shown instead of the research form when this browser has no Steel key, or won't keep one. */
export function ResearchKeyCard({ blocked }: { blocked: boolean }) {
    return (
        <section aria-label="Research the company" className="rounded-card border border-border-subtle bg-white/2 p-4">
            <p className="flex items-center gap-2 text-[13px] font-medium text-fg-primary">
                <Globe className="size-4 text-fg-tertiary" aria-hidden />
                Research the company
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-fg-secondary">
                Read the job ad and the company&apos;s site for you, using your own Steel account.
                {blocked && " Your browser isn't keeping site data, so a Steel key can't be saved here."}
            </p>
            <Link href={STEEL_SETTINGS_HREF} className="mt-2 inline-block text-[13px] text-accent-text underline-offset-2 hover:underline">
                Add your Steel key in Settings
            </Link>
        </section>
    );
}
