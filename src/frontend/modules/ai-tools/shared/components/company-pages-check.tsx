import type { CompanyPageFinding } from "@/shared/contracts/company-research";

import { groupByUrl } from "../lib/research-input";
import { PostingCheck } from "./posting-check";

export const COMPANY_TRIMMED_NOTE = "Some company pages were shortened to fit your AI's limit.";

/** What the company pages hid for AI tools, and a note when they were cut to fit. Nothing when both are empty. */
export function CompanyPagesCheck({ findings, trimmed }: { findings: CompanyPageFinding[]; trimmed: boolean }) {
    if (findings.length === 0 && !trimmed) return null;
    return (
        <div className="space-y-3">
            {findings.length > 0 && (
                <>
                    <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-fg-primary">Company pages</h3>
                    {groupByUrl(findings).map(([url, group]) => (
                        <div key={url} className="space-y-1.5">
                            {/* Text, not a link: the address belongs to a page nobody has vetted. */}
                            <p className="break-all text-[12px] text-fg-tertiary">{url}</p>
                            <PostingCheck findings={group} subject="page" />
                        </div>
                    ))}
                </>
            )}
            {trimmed && <p className="text-[13px] text-fg-tertiary">{COMPANY_TRIMMED_NOTE}</p>}
        </div>
    );
}
