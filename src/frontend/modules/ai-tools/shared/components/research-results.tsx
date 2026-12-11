import { Check, X } from "lucide-react";

import type { CompanyResearch } from "@/shared/contracts/company-research";

import { researchCostLabel } from "../lib/company-research";
import type { ResearchResult } from "../lib/run-research";

/** The pages a run read, each with a remove button, and the ones that failed with why. */
export function ResearchResults({
    result,
    company,
    fromCache,
    onRemove,
}: {
    result: ResearchResult;
    fromCache: boolean;
    company: CompanyResearch | undefined;
    onRemove: (url: string) => void;
}) {
    return (
        <div className="space-y-2">
            <ul className="divide-y divide-border-subtle text-[13px]">
                <li className="flex items-center gap-2 py-2">
                    <Check className="size-4 shrink-0 text-accent-text" aria-label="Read" />
                    <span className="min-w-0 flex-1 truncate text-fg-primary">Job ad: {result.job.title || result.job.url}</span>
                </li>
                {company?.pages.map((page) => (
                    <li key={page.url} className="flex items-center gap-2 py-2">
                        <Check className="size-4 shrink-0 text-accent-text" aria-label="Read" />
                        <span className="min-w-0 flex-1 truncate text-fg-primary">
                            {page.url.replace(/^https?:\/\//, "")}
                            {page.title && <span className="text-fg-tertiary"> – {page.title}</span>}
                        </span>
                        <button
                            type="button"
                            onClick={() => onRemove(page.url)}
                            className="shrink-0 text-fg-tertiary underline-offset-2 hover:text-fg-primary hover:underline"
                        >
                            Remove
                        </button>
                    </li>
                ))}
                {result.failed.map((failure) => (
                    <li key={failure.url} className="flex items-start gap-2 py-2">
                        <X className="mt-0.5 size-4 shrink-0 text-status-amber" aria-label="Not read" />
                        <span className="min-w-0 flex-1 text-fg-tertiary">
                            <span className="break-all">{failure.url.replace(/^https?:\/\//, "")}</span>
                            {" – "}
                            <span className="text-status-amber">{failure.message}</span>
                        </span>
                    </li>
                ))}
            </ul>
            <p className="text-[12px] text-fg-tertiary">
                {fromCache
                    ? "From earlier in this session · no new cost"
                    : `Read ${result.scrapes} ${result.scrapes === 1 ? "page" : "pages"} · about ${researchCostLabel(result.scrapes)} on your Steel account`}
            </p>
        </div>
    );
}
