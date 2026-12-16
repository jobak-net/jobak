/**
 * The only code in Jobak that talks to Steel, straight from the browser with
 * the user's own API key. Jobak's server is never involved: the key stays in
 * this browser and goes to Steel in a `steel-api-key` header, never in a URL.
 *
 * This file is an exception to "call `clientFetch`, never `fetch`"
 * (AGENTS.md, docs/technical/frontend/data-fetching.md): `clientFetch` is built for
 * Jobak's own API. It calls `https://api.steel.dev` and nothing else, and its
 * calls still run through TanStack Query.
 */

export const STEEL_SCRAPE_URL = "https://api.steel.dev/v1/scrape";

export interface PageLink {
    url: string;
    text: string;
}

export interface ScrapedPage {
    url: string;
    title: string;
    markdown: string;
    statusCode: number | null;
    links: PageLink[];
    jsonLd: unknown[];
}

export type SteelErrorKind = "bad-key" | "no-credit" | "rate-limited" | "network" | "failed";

export class SteelError extends Error {
    constructor(
        readonly kind: SteelErrorKind,
        readonly status?: number,
    ) {
        super(`Steel error: ${kind}${status ? ` (${status})` : ""}`);
        this.name = "SteelError";
    }
}

export const STEEL_ERROR_MESSAGES: Record<SteelErrorKind, string> = {
    "bad-key": "The Steel key was refused. Check it in Settings → Web research.",
    "no-credit": "Your Steel account is out of credit.",
    "rate-limited": "Steel is busy for a minute. Try again shortly.",
    network: "Couldn't reach Steel.",
    failed: "Steel couldn't read that page.",
};

/** TanStack's `retry` for Steel calls: at most two more tries, only for failures a second try can fix. */
export function retrySteel(failureCount: number, error: unknown): boolean {
    return error instanceof SteelError && (error.kind === "rate-limited" || error.kind === "network") && failureCount < 2;
}

function kindFor(status: number): SteelErrorKind {
    if (status === 401 || status === 403) return "bad-key";
    if (status === 402) return "no-credit";
    if (status === 429) return "rate-limited";
    return "failed";
}

interface RawScrape {
    content?: { markdown?: string };
    metadata?: { title?: string; statusCode?: number; jsonLd?: unknown[] };
    links?: PageLink[];
}

/** Reads one page through Steel and returns it as markdown with its links and structured data. */
export async function scrapePage(
    key: string,
    url: string,
    deps: { fetch?: typeof fetch; signal?: AbortSignal } = {},
): Promise<ScrapedPage> {
    const doFetch = deps.fetch ?? fetch;
    let response: Response;
    try {
        response = await doFetch(STEEL_SCRAPE_URL, {
            method: "POST",
            headers: { "content-type": "application/json", "steel-api-key": key },
            body: JSON.stringify({ url, format: ["markdown"], delay: 1500 }),
            signal: deps.signal,
        });
    } catch {
        throw new SteelError("network");
    }
    if (!response.ok) throw new SteelError(kindFor(response.status), response.status);

    let raw: RawScrape;
    try {
        raw = (await response.json()) as RawScrape;
    } catch {
        throw new SteelError("failed", response.status);
    }
    // Steel's answer is outside our control: take only fields of the right type.
    const { content, metadata, links } = raw ?? {};
    return {
        url,
        title: typeof metadata?.title === "string" ? metadata.title : "",
        markdown: typeof content?.markdown === "string" ? content.markdown : "",
        statusCode: typeof metadata?.statusCode === "number" ? metadata.statusCode : null,
        links: Array.isArray(links) ? links : [],
        jsonLd: Array.isArray(metadata?.jsonLd) ? metadata.jsonLd : [],
    };
}
