import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BoardSkeleton } from "@/frontend/modules/applications/components/applications-board";

/*
 * While the board loads, it must read as loading, not as an empty board that
 * then fills up: no "Nothing here", no counts of 0.
 */
const html = renderToStaticMarkup(createElement(BoardSkeleton));

test("the loading board says it is loading", () => {
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /Loading your applications/);
});

test("the loading board shows no empty columns or counts", () => {
    assert.doesNotMatch(html, /Nothing here/);
    assert.doesNotMatch(html, />0</);
});
