/**
 * One company-research run, in the browser: read the job ad, then the
 * company's home page and up to three more of its pages, one at a time. The
 * Steel key is only handed to `scrapePage`; it is never put in a message, a
 * log or the cache.
 */

import type { CompanyPage, CompanyResearch } from "@/shared/contracts/company-research";
import { COMPANY_RESEARCH_LIMITS } from "@/shared/contracts/company-research";

import {
    BLOCKED_MESSAGES,
    blockedReason,
    cleanPageText,
    jobFieldsFrom,
    normaliseSiteUrl,
    pickCompanyLinks,
    RESEARCH_LIMITS,
} from "./company-research";
import { STEEL_ERROR_MESSAGES, SteelError, scrapePage, type ScrapedPage } from "./steel-client";

export interface ResearchedJob {
    url: string;
    title: string;
    company: string;
    posting: string;
}

export interface ResearchFailure {
    url: string;
    message: string;
    /** True for a failure a second try can fix (Steel busy, no network), so the result is not cached. */
    retryable: boolean;
}

export interface ResearchResult {
    job: ResearchedJob;
    company: CompanyResearch | undefined;
    failed: ResearchFailure[];
    scrapes: number;
}

export function researchCacheKey(accountId: string, jobUrl: string, website: string): string {
    return `jobak.research.${accountId}.${jobUrl}|${website}`;
}

/** A run-stopping error: plain message for the user, the Steel error kept as `cause` so the retry rule can read it. */
function stop(message: string, cause?: unknown): Error {
    return new Error(message, { cause });
}

function steelMessage(error: unknown): string {
    return error instanceof SteelError ? STEEL_ERROR_MESSAGES[error.kind] : STEEL_ERROR_MESSAGES.failed;
}

function readJobAd(page: ScrapedPage): ResearchedJob {
    const reason = blockedReason(page);
    const fields = jobFieldsFrom(page);
    // Job boards often carry the ad in JSON-LD only, which the empty check ignores:
    // an "empty" page goes on only when the JSON-LD gave a real posting.
    if (reason === "blocked" || reason === "status" || (reason === "empty" && fields.posting.length < RESEARCH_LIMITS.minPageText)) {
        throw stop(BLOCKED_MESSAGES[reason ?? "empty"](page.statusCode));
    }
    return { url: page.url, ...fields };
}

export async function runResearch(
    input: { key: string; jobUrl: string; website: string },
    deps: { scrape?: typeof scrapePage } = {},
): Promise<ResearchResult> {
    const scrape = deps.scrape ?? scrapePage;
    let scrapes = 0;
    const read = async (url: string) => {
        scrapes += 1;
        return scrape(input.key, url);
    };

    let jobPage: ScrapedPage;
    try {
        jobPage = await read(input.jobUrl);
    } catch (error) {
        throw stop(steelMessage(error), error);
    }
    const job = readJobAd(jobPage);

    const failed: ResearchFailure[] = [];
    const pages: CompanyPage[] = [];
    const website = normaliseSiteUrl(input.website);

    const readCompanyPage = async (url: string): Promise<ScrapedPage | null> => {
        if (url.length > COMPANY_RESEARCH_LIMITS.url) return null;
        let page: ScrapedPage;
        try {
            page = await read(url);
        } catch (error) {
            if (error instanceof SteelError && (error.kind === "bad-key" || error.kind === "no-credit")) {
                throw stop(STEEL_ERROR_MESSAGES[error.kind], error);
            }
            const retryable = error instanceof SteelError && (error.kind === "rate-limited" || error.kind === "network");
            failed.push({ url, message: steelMessage(error), retryable });
            return null;
        }
        const reason = blockedReason(page);
        if (reason) {
            failed.push({ url, message: BLOCKED_MESSAGES[reason](page.statusCode), retryable: false });
            return null;
        }
        pages.push({
            url,
            title: page.title.slice(0, COMPANY_RESEARCH_LIMITS.title),
            text: cleanPageText(page.markdown, RESEARCH_LIMITS.pageText),
        });
        return page;
    };

    if (website) {
        const home = await readCompanyPage(website);
        if (home) {
            for (const url of pickCompanyLinks(home.url || website, home.links)) await readCompanyPage(url);
        }
    }

    return { job, company: pages.length > 0 && website ? { website, pages } : undefined, failed, scrapes };
}
