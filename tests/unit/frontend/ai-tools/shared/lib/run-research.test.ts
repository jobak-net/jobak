import assert from "node:assert/strict";
import { test } from "node:test";

import { BLOCKED_MESSAGES } from "@/frontend/modules/ai-tools/shared/lib/company-research";
import { researchCacheKey, runResearch } from "@/frontend/modules/ai-tools/shared/lib/run-research";
import { STEEL_ERROR_MESSAGES, SteelError, type ScrapedPage } from "@/frontend/modules/ai-tools/shared/lib/steel-client";

const BODY = "Acme builds tools for small shops and cares about plain language. ".repeat(60);

function page(url: string, over: Partial<ScrapedPage> = {}): ScrapedPage {
    return { url, title: "Page", markdown: BODY, statusCode: 200, links: [], jsonLd: [], ...over };
}

const HOME_LINKS = [
    { url: "https://acme.com/about", text: "About" },
    { url: "https://acme.com/values", text: "Values" },
    { url: "https://acme.com/careers", text: "Careers" },
    { url: "https://acme.com/products", text: "Products" },
];

function fakeScrape(
    handler: (url: string, call: number) => ScrapedPage | Error = (url) => page(url, url === "https://acme.com/" ? { links: HOME_LINKS } : {}),
) {
    const calls: string[] = [];
    const scrape = async (_key: string, url: string) => {
        calls.push(url);
        const out = handler(url, calls.length);
        if (out instanceof Error) throw out;
        return out;
    };
    return { calls, scrape };
}

const input = { key: "secret-key", jobUrl: "https://jobs.acme.com/1", website: "acme.com" };

test("runResearch reads the job ad, then the home and up to 3 company pages", async () => {
    const { calls, scrape } = fakeScrape();
    const result = await runResearch(input, { scrape });
    assert.equal(calls.length, 5);
    assert.equal(calls[0], "https://jobs.acme.com/1");
    assert.equal(calls[1], "https://acme.com/");
    assert.equal(result.scrapes, 5);
    assert.equal(result.company?.pages.length, 4);
    assert.equal(result.company?.website, "https://acme.com/");
    for (const p of result.company?.pages ?? []) assert.ok(p.text.length <= 2_500);
});

test("runResearch stops on a blocked job ad", async () => {
    const { calls, scrape } = fakeScrape((url) => page(url, { title: "Just a moment..." }));
    await assert.rejects(runResearch(input, { scrape }), new Error(BLOCKED_MESSAGES.blocked(null)));
    assert.equal(calls.length, 1);
});

test("runResearch keeps an empty-looking job ad when JSON-LD carries the posting", async () => {
    const jsonLd = [{ "@type": "JobPosting", title: "Dev", description: `<p>${"Build things. ".repeat(30)}</p>` }];
    const { scrape } = fakeScrape((url) => page(url, { markdown: "", jsonLd }));
    const result = await runResearch({ ...input, website: "" }, { scrape });
    assert.ok(result.job.posting.startsWith("Build things."));
});

test("runResearch stops on a job ad that answers with an error status", async () => {
    const { scrape } = fakeScrape((url) => page(url, { statusCode: 404 }));
    await assert.rejects(runResearch(input, { scrape }), new Error(BLOCKED_MESSAGES.status(404)));
});

test("runResearch stops on an empty job ad with no JSON-LD, even when the page has a little junk text", async () => {
    const { scrape } = fakeScrape((url) => page(url, { markdown: "Loading..." }));
    await assert.rejects(runResearch(input, { scrape }), new Error(BLOCKED_MESSAGES.empty(200)));
});

test("runResearch stops on an empty job ad whose JSON-LD posting is only a few words", async () => {
    const jsonLd = [{ "@type": "JobPosting", title: "Dev", description: "Short" }];
    const { scrape } = fakeScrape((url) => page(url, { markdown: "", jsonLd }));
    await assert.rejects(runResearch(input, { scrape }), new Error(BLOCKED_MESSAGES.empty(200)));
});

test("runResearch marks transient company-page failures as retryable", async () => {
    const { scrape } = fakeScrape((url, call) =>
        call === 3 ? new SteelError("rate-limited") : call === 4 ? new SteelError("failed") : call === 5 ? new SteelError("network") : page(url, url === "https://acme.com/" ? { links: HOME_LINKS } : {}),
    );
    const result = await runResearch(input, { scrape });
    assert.deepEqual(result.failed.map((f) => f.retryable), [true, false, true]);
});

test("runResearch without a website reads only the job ad", async () => {
    const { calls, scrape } = fakeScrape();
    const result = await runResearch({ ...input, website: "  " }, { scrape });
    assert.equal(result.company, undefined);
    assert.equal(result.scrapes, 1);
    assert.equal(calls.length, 1);
});

test("runResearch keeps earlier pages when a later scrape fails", async () => {
    const { scrape } = fakeScrape((url, call) =>
        call === 4 ? new SteelError("rate-limited") : page(url, url === "https://acme.com/" ? { links: HOME_LINKS } : {}),
    );
    const result = await runResearch(input, { scrape });
    assert.equal(result.company?.pages.length, 3);
    assert.equal(result.failed.length, 1);
    assert.equal(result.failed[0]?.message, STEEL_ERROR_MESSAGES["rate-limited"]);
    assert.equal(result.failed[0]?.url, "https://acme.com/values");
    assert.equal(result.failed[0]?.retryable, true);
});

test("runResearch sends a blocked home page to failed and follows no links", async () => {
    const { calls, scrape } = fakeScrape((url, call) => (call === 1 ? page(url) : page(url, { title: "Access denied", links: HOME_LINKS })));
    const result = await runResearch(input, { scrape });
    assert.equal(calls.length, 2);
    assert.equal(result.company, undefined);
    assert.equal(result.failed[0]?.message, BLOCKED_MESSAGES.blocked(null));
});

test("runResearch stops the run when a company page is refused for the key or credit", async () => {
    for (const kind of ["bad-key", "no-credit"] as const) {
        const { scrape } = fakeScrape((url, call) => (call === 3 ? new SteelError(kind) : page(url, { links: HOME_LINKS })));
        await assert.rejects(runResearch(input, { scrape }), (e: Error) => e.message === STEEL_ERROR_MESSAGES[kind]);
    }
});

test("runResearch throws any error on the job ad", async () => {
    const { scrape } = fakeScrape(() => new SteelError("network"));
    await assert.rejects(runResearch(input, { scrape }), (e: Error) => e.message === STEEL_ERROR_MESSAGES.network);
});

test("runResearch caps titles at 200 and skips URLs over 2,000 characters", async () => {
    const long = `https://acme.com/about/${"a".repeat(2_100)}`;
    const { calls, scrape } = fakeScrape((url) =>
        url === "https://acme.com/" ? page(url, { title: "T".repeat(300), links: [{ url: long, text: "About" }, ...HOME_LINKS.slice(1, 2)] }) : page(url),
    );
    const result = await runResearch(input, { scrape });
    assert.ok(!calls.includes(long));
    assert.equal(result.company?.pages[0]?.title.length, 200);
});

test("runResearch keys the cache by both URLs", () => {
    assert.notEqual(researchCacheKey("a", "u1", "w1"), researchCacheKey("a", "u1", "w2"));
    assert.equal(researchCacheKey("a", "u1", "w1"), "jobak.research.a.u1|w1");
});
