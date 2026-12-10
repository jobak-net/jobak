import { fitCompanyPages } from "@/shared/ai-tools";
import type { CompanyResearch } from "@/shared/contracts/company-research";

import type { ResearchedJob } from "./run-research";

/** The job fields research can fill. */
export type JobFieldKey = "company" | "title" | "posting";

/** How long each field may be, so what research fills never fails the tool's own check. */
export type JobFieldLimits = Record<JobFieldKey, number>;

/** The job ad's values, each cut to its field's limit. */
export function jobFieldValues(job: ResearchedJob, limits: JobFieldLimits): Record<JobFieldKey, string> {
    return {
        company: job.company.trim().slice(0, limits.company),
        title: job.title.trim().slice(0, limits.title),
        posting: job.posting.trim().slice(0, limits.posting),
    };
}

/**
 * The company pages as a request carries them: trimmed to the tool's cap (the
 * server would refuse more), and absent when nothing is left.
 */
export function companyForRequest(
    company: CompanyResearch | undefined,
    maxChars: number,
): { company?: CompanyResearch; trimmed: boolean } {
    if (!company) return { trimmed: false };
    const fitted = fitCompanyPages(company.pages, maxChars);
    if (fitted.pages.length === 0) return { trimmed: fitted.trimmed };
    return { company: { website: company.website, pages: fitted.pages }, trimmed: fitted.trimmed };
}
