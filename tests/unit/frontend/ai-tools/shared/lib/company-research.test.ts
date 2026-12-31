import assert from "node:assert/strict";
import { test } from "node:test";

import {
    BLOCKED_MESSAGES,
    blockedReason,
    cleanPageText,
    jobFieldsFrom,
    normaliseSiteUrl,
    pickCompanyLinks,
    researchCostLabel,
} from "@/frontend/modules/ai-tools/shared/lib/company-research";
import type { ScrapedPage } from "@/frontend/modules/ai-tools/shared/lib/steel-client";

function page(over: Partial<ScrapedPage>): ScrapedPage {
    return { url: "https://acme.com/x", title: "", markdown: "", statusCode: 200, links: [], jsonLd: [], ...over };
}

const link = (url: string, text = "") => ({ url, text });

test("normaliseSiteUrl adds https and rejects non-URLs", () => {
    assert.equal(normaliseSiteUrl(" acme.com "), "https://acme.com/");
    assert.equal(normaliseSiteUrl("http://acme.com/a"), "http://acme.com/a");
    assert.equal(normaliseSiteUrl("not a url"), null);
    assert.equal(normaliseSiteUrl("localhost"), null);
    assert.equal(normaliseSiteUrl("mailto:a@acme.com"), null);
    assert.equal(normaliseSiteUrl(""), null);
});

test("pickCompanyLinks prefers about, then values, then culture, then careers, then products", () => {
    const links = [
        link("https://acme.com/products"),
        link("https://acme.com/careers"),
        link("https://acme.com/life-at-acme"),
        link("https://acme.com/our-values"),
        link("https://acme.com/about-us"),
    ];
    assert.deepEqual(pickCompanyLinks("https://acme.com/", links), [
        "https://acme.com/about-us",
        "https://acme.com/our-values",
        "https://acme.com/life-at-acme",
    ]);
});

test("pickCompanyLinks accepts bare hosts and subdomains", () => {
    const home = normaliseSiteUrl("acme.com") as string;
    const links = [
        link("https://www.acme.com/about"),
        link("https://careers.acme.com/", "Careers"),
        link("https://acme.co/about"),
        link("https://linkedin.com/company/acme"),
        link("mailto:hr@acme.com", "About"),
        link("https://acme.com/", "About"),
        link("https://www.acme.com/about/#team"),
        link("https://www.acme.com/about/"),
        { text: "About" } as unknown as { url: string; text: string },
    ];
    assert.deepEqual(pickCompanyLinks(home, links), ["https://www.acme.com/about", "https://careers.acme.com/"]);
});

test("pickCompanyLinks matches Arabic link text", () => {
    assert.deepEqual(pickCompanyLinks("https://acme.com/", [link("https://acme.com/p1", "من نحن")]), [
        "https://acme.com/p1",
    ]);
});

test("pickCompanyLinks survives malformed percent-encoding", () => {
    assert.deepEqual(
        pickCompanyLinks("https://acme.com/", [link("https://acme.com/100%", "About"), link("https://acme.com/about")]),
        ["https://acme.com/100%", "https://acme.com/about"],
    );
});

test("cleanPageText strips images, link-only lines and extra blank lines", () => {
    const md = "![logo](x.png)\n[Home](/)\n\nWe build   tools.\n\n\n\n[Read more](/a) about us";
    assert.equal(cleanPageText(md), "We build tools.\n\nRead more about us");
});

test("cleanPageText cuts at a word boundary", () => {
    assert.equal(cleanPageText("alpha beta gamma", 12), "alpha beta");
});

test("blockedReason flags challenge pages", () => {
    assert.equal(blockedReason(page({ title: "Just a moment..." })), "blocked");
    assert.equal(blockedReason(page({ title: "Attention Required! | Cloudflare" })), "blocked");
    assert.equal(blockedReason(page({ markdown: "Please Verify you are human to go on" })), "blocked");
    assert.equal(blockedReason(page({ markdown: "Sorry, you have been blocked" })), "blocked");
});

test("blockedReason flags short sign-in pages", () => {
    assert.equal(blockedReason(page({ markdown: "Sign in to continue" })), "empty");
});

test("blockedReason flags error statuses", () => {
    assert.equal(blockedReason(page({ statusCode: 404, markdown: "x".repeat(600) })), "status");
    assert.equal(blockedReason(page({ markdown: "word ".repeat(120) })), null);
});

test("BLOCKED_MESSAGES words each reason", () => {
    assert.match(BLOCKED_MESSAGES.status(404), /status 404/);
    assert.match(BLOCKED_MESSAGES.blocked(null), /Paste the job ad/);
});

test("jobFieldsFrom prefers JSON-LD", () => {
    const jsonLd = [
        "junk",
        null,
        {
            "@type": "JobPosting",
            title: "Backend Engineer",
            hiringOrganization: { name: "Acme" },
            description: "<p>Build <b>APIs</b></p>",
        },
    ];
    assert.deepEqual(jobFieldsFrom(page({ jsonLd })), {
        title: "Backend Engineer",
        company: "Acme",
        posting: "Build APIs",
    });
});

test("jobFieldsFrom finds JobPosting in @graph with array @type", () => {
    const jsonLd = [{ "@graph": [{ "@type": ["JobPosting"], title: "QA", hiringOrganization: "Beta", description: "Test" }] }];
    assert.deepEqual(jobFieldsFrom(page({ jsonLd })), { title: "QA", company: "Beta", posting: "Test" });
});

test("jobFieldsFrom falls back to the page title", () => {
    const markdown = "Join us.\n\nYou will build things.";
    assert.deepEqual(jobFieldsFrom(page({ title: "Backend Engineer - Acme | Careers", markdown })), {
        title: "Backend Engineer",
        company: "Acme",
        posting: cleanPageText(markdown, 12_000),
    });
});

test("researchCostLabel prices a run at half a cent a page", () => {
    assert.equal(researchCostLabel(5), "$0.025");
    assert.equal(researchCostLabel(2), "$0.01");
    assert.equal(researchCostLabel(3), "$0.015");
    assert.equal(researchCostLabel(1), "$0.005");
});

/** A JobPosting whose description is `html`, as the JSON-LD would carry it. */
const posting = (html: string) =>
    jobFieldsFrom(page({ jsonLd: [{ "@type": "JobPosting", title: "Dev", hiringOrganization: { name: "Acme" }, description: html }] })).posting;

test("jobFieldsFrom decodes each entity once: an escaped entity stays as written", () => {
    assert.equal(posting("Use &amp;lt;b&amp;gt; for bold &amp; more"), "Use &lt;b&gt; for bold & more");
});

