import assert from "node:assert/strict";
import { test } from "node:test";

import { pageText, type PdfLink, type PdfTextItem } from "@/frontend/modules/ai-tools/shared/lib/pdf-text";

/** A text item at (x, y) on the page, 10 units tall, `width` wide. */
const item = (str: string, x: number, y: number, width: number, hasEOL = false): PdfTextItem => ({
    str,
    transform: [10, 0, 0, 10, x, y],
    width,
    height: 10,
    hasEOL,
});
/** A link covering x1..x2 on the line whose baseline is y. */
const link = (url: string, x1: number, x2: number, y: number): PdfLink => ({ url, rect: [x1, y - 2, x2, y + 10] });

test("without links, the text is read as before", () => {
    assert.equal(pageText([item("Hamdy Emad", 0, 700, 80, true), item("Cairo", 0, 680, 40)], []), "Hamdy Emad\nCairo");
});

test("a linked word keeps its address", () => {
    const items = [item("Portfolio", 0, 700, 60), item(" · ", 60, 700, 10), item("GitHub", 70, 700, 40)];
    const links = [link("https://hamdy.dev/", 0, 60, 700), link("https://github.com/hamdy", 70, 110, 700)];
    assert.equal(pageText(items, links), "Portfolio (https://hamdy.dev/) · GitHub (https://github.com/hamdy)");
});

test("a link that already shows its address isn't repeated", () => {
    const items = [item("github.com/hamdy", 0, 700, 100)];
    assert.equal(pageText(items, [link("https://www.github.com/hamdy/", 0, 100, 700)]), "github.com/hamdy");
});

test("an email link shows the address, not mailto:", () => {
    assert.equal(pageText([item("Email", 0, 700, 30)], [link("mailto:me@hamdy.dev", 0, 30, 700)]), "Email (me@hamdy.dev)");
});

test("a link at the end of a line keeps its address on that line", () => {
    const items = [item("LinkedIn", 0, 700, 50, true), item("Experience", 0, 680, 60)];
    assert.equal(pageText(items, [link("https://linkedin.com/in/hamdy", 0, 50, 700)]), "LinkedIn (https://linkedin.com/in/hamdy)\nExperience");
});

test("a link over several words is labelled once, after the last", () => {
    const items = [item("Live", 0, 700, 25), item(" ", 25, 700, 5), item("demo", 30, 700, 30)];
    assert.equal(pageText(items, [link("https://demo.app", 0, 60, 700)]), "Live demo (https://demo.app)");
});

test("a link over no text (an icon) is listed at the end of the page", () => {
    const items = [item("Hamdy Emad", 0, 700, 80)];
    assert.equal(pageText(items, [link("https://behance.net/hamdy", 300, 320, 700)]), "Hamdy Emad\nhttps://behance.net/hamdy");
});

test("an icon link to an address already on the page isn't listed again", () => {
    const items = [item("behance.net/hamdy", 0, 700, 100)];
    assert.equal(pageText(items, [link("https://behance.net/hamdy", 300, 320, 700)]), "behance.net/hamdy");
});

test("links inside one text item each keep their address (pdf.js merges a line's runs)", () => {
    // 10 units a character: "Portfolio" is 0–90, "GitHub" 120–180, "me@hamdy.dev" 210–330.
    const items = [item("Portfolio | GitHub | me@hamdy.dev", 0, 700, 330)];
    const links = [
        link("https://hamdy.dev/", 0, 90, 700),
        link("https://github.com/hamdy", 120, 180, 700),
        link("mailto:me@hamdy.dev", 210, 330, 700),
    ];
    assert.equal(pageText(items, links), "Portfolio (https://hamdy.dev/) | GitHub (https://github.com/hamdy) | me@hamdy.dev");
});

test("a link box a little off the text still labels the word, not the separator after it", () => {
    // The box reaches one character past "Portfolio", over the space.
    const items = [item("Portfolio | GitHub", 0, 700, 180)];
    assert.equal(pageText(items, [link("https://hamdy.dev/", 0, 100, 700)]), "Portfolio (https://hamdy.dev/) | GitHub");
});

test("a link over only a space (an icon beside the text) is listed at the end of the page", () => {
    const items = [item("Hamdy  Emad", 0, 700, 110)];
    assert.equal(pageText(items, [link("https://dribbble.com/hamdy", 51, 59, 700)]), "Hamdy  Emad\nhttps://dribbble.com/hamdy");
});

test("a link is widened to whole words: estimated letter positions can cut a word", () => {
    // "Portfolio" is 0–90 and "GitHub" 120–180, but the boxes stop and start mid-word.
    const items = [item("Portfolio | GitHub", 0, 700, 180)];
    const links = [link("https://hamdy.dev/", 0, 75, 700), link("https://github.com/hamdy", 135, 180, 700)];
    assert.equal(pageText(items, links), "Portfolio (https://hamdy.dev/) | GitHub (https://github.com/hamdy)");
});
