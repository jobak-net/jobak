import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CookieNoticeBar } from "@/frontend/modules/cookie-notice/components/cookie-notice-bar";

const html = renderToStaticMarkup(createElement(CookieNoticeBar, { onDismiss: () => {} }));

test("the notice says which cookies are used and that none track", () => {
    assert.match(html, /keep you signed in/);
    assert.match(html, /referr/);
    assert.match(html, /No tracking/);
});

test("the notice links to the cookie section of the privacy policy and can be dismissed", () => {
    assert.match(html, /href="\/privacy#cookies"/);
    assert.match(html, /<button[^>]*>OK<\/button>/);
    assert.match(html, /role="region"/);
});
