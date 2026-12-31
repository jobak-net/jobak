/**
 * Pure helpers for company research: picking which pages to read, cleaning
 * scraped text, spotting pages that did not really load, and pulling job
 * fields out of a scraped job ad. No network and no storage here.
 */

import type { PageLink, ScrapedPage } from "./steel-client";

export const RESEARCH_LIMITS = { companyLinks: 3, pageText: 2_500, postingText: 12_000, minPageText: 200 } as const;

/** What Steel charges for one page read, in dollars. */
const PAGE_PRICE = 0.005;

/** "$0.025" for 5 pages: what a run cost, for the line under the results. */
export function researchCostLabel(pages: number): string {
    return `$${(pages * PAGE_PRICE).toFixed(3).replace(/0$/, "")}`;
}

export type BlockedReason = "blocked" | "empty" | "status";

export const BLOCKED_MESSAGES: Record<BlockedReason, (statusCode: number | null) => string> = {
    blocked: () => "This site blocked the reader. Paste the job ad instead.",
    empty: () => "That page had no readable text.",
    status: (statusCode) => `That page didn't load (status ${statusCode}).`,
};

/** Link groups in order of preference, matched against the URL path and the link text. */
const LINK_GROUPS: readonly (readonly string[])[] = [
    ["about", "about-us", "who-we-are", "company", "من نحن", "عن الشركة", "من-نحن"],
    ["mission", "values", "our-values", "قيمنا"],
    ["culture", "life", "team", "people"],
    ["careers", "join-us", "الوظائف"],
    ["products", "solutions", "services"],
];

const BLOCKED_TITLE = /just a moment|attention required|access denied|are you a robot/i;
const BLOCKED_TEXT = /verify you are human|sorry, you have been blocked|enable javascript and cookies to continue/i;

function parseWebUrl(value: string, base?: string): URL | null {
    try {
        const url = new URL(value, base);
        return url.protocol === "http:" || url.protocol === "https:" ? url : null;
    } catch {
        return null;
    }
}

export function normaliseSiteUrl(input: string): string | null {
    const text = input.trim();
    if (!text || /\s/.test(text)) return null;
    const url = parseWebUrl(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    return url && url.hostname.includes(".") ? url.href : null;
}

function bareHost(url: URL): string {
    return url.hostname.toLowerCase().replace(/^www\./, "");
}

function sameSite(a: URL, b: URL): boolean {
    const x = bareHost(a);
    const y = bareHost(b);
    return x === y || x.endsWith(`.${y}`) || y.endsWith(`.${x}`);
}

function withoutHash(url: URL): string {
    const copy = new URL(url.href);
    copy.hash = "";
    return copy.href;
}

function dedupeKey(url: URL): string {
    return withoutHash(url).replace(/\/+$/, "");
}

function groupOf(url: URL, text: string): number {
    let path = url.pathname;
    try {
        path = decodeURIComponent(path);
    } catch {
        // Malformed percent-encoding: match against the raw path.
    }
    const haystack = `${path} ${text}`.toLowerCase();
    return LINK_GROUPS.findIndex((words) => words.some((word) => haystack.includes(word)));
}

export function pickCompanyLinks(homeUrl: string, links: PageLink[], max: number = RESEARCH_LIMITS.companyLinks): string[] {
    const home = parseWebUrl(homeUrl);
    if (!home) return [];
    const seen = new Set([dedupeKey(home)]);
    const ranked: { group: number; url: string }[] = [];
    for (const link of links) {
        if (typeof link?.url !== "string") continue;
        const url = parseWebUrl(link.url, home.href);
        if (!url || !sameSite(url, home)) continue;
        const key = dedupeKey(url);
        if (seen.has(key)) continue;
        const group = groupOf(url, typeof link.text === "string" ? link.text : "");
        if (group === -1) continue;
        seen.add(key);
        ranked.push({ group, url: withoutHash(url) });
    }
    ranked.sort((a, b) => a.group - b.group);
    return ranked.slice(0, max).map((entry) => entry.url);
}

export function cleanPageText(markdown: string, max: number = RESEARCH_LIMITS.pageText): string {
    const lines = markdown
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .split("\n")
        .filter((line) => !/^\s*(?:[-*+]\s+)?(?:\[[^\]]*\]\([^)]*\)[\s|,·•-]*)+$/.test(line))
        .map((line) => line.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[ \t]+/g, " ").trim());
    const text = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    if (text.length <= max) return text;
    const cut = text.slice(0, max);
    const space = cut.search(/\s\S*$/);
    return (space > 0 ? cut.slice(0, space) : cut).trimEnd();
}

export function blockedReason(page: ScrapedPage): BlockedReason | null {
    if (BLOCKED_TITLE.test(page.title) || BLOCKED_TEXT.test(page.markdown)) return "blocked";
    if (page.statusCode !== null && page.statusCode >= 400) return "status";
    if (cleanPageText(page.markdown, Infinity).length < RESEARCH_LIMITS.minPageText) return "empty";
    return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isJobPosting(node: Record<string, unknown>): boolean {
    const type = node["@type"];
    return Array.isArray(type) ? type.includes("JobPosting") : type === "JobPosting";
}

function findJobPosting(jsonLd: unknown[]): Record<string, unknown> | null {
    for (const entry of jsonLd) {
        if (!isRecord(entry)) continue;
        if (isJobPosting(entry)) return entry;
        if (Array.isArray(entry["@graph"])) {
            const inGraph = findJobPosting(entry["@graph"]);
            if (inGraph) return inGraph;
        }
    }
    return null;
}

function text(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

/**
 * A posting's HTML as plain text. The result is only ever shown as text (a
 * textarea, a prompt), never as HTML; still, tags are stripped until none is
 * left (a tag split around another one comes back together once the inner one
 * goes), and entities are decoded in one pass, so "&amp;lt;" stays "&lt;".
 */
function htmlToText(html: string): string {
    let text = html.replace(/<\s*(br|\/p|\/li|\/div|\/h\d)\b[^>]*>/gi, "\n");
    for (let previous = ""; previous !== text; ) {
        previous = text;
        text = text.replace(/<[^<>]*>/g, "");
    }
    return text.replace(/[<>]/g, "").replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name: string) => ENTITIES[name]!);
}

function fromPageTitle(title: string): { title: string; company: string } {
    const [head = ""] = title.split("|");
    const [role = "", company = ""] = head.split(/\s+[-–—]\s+/);
    return { title: role.trim(), company: company.trim() };
}

export function jobFieldsFrom(page: ScrapedPage): { title: string; company: string; posting: string } {
    const fallback = fromPageTitle(page.title);
    const job = findJobPosting(page.jsonLd);
    const org = job?.hiringOrganization;
    const description = job ? cleanPageText(htmlToText(text(job.description)), RESEARCH_LIMITS.postingText) : "";
    return {
        title: text(job?.title) || fallback.title,
        company: text(isRecord(org) ? org.name : org) || fallback.company,
        posting: description || cleanPageText(page.markdown, RESEARCH_LIMITS.postingText),
    };
}
