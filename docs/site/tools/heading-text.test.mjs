import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { headingText as buildHeadingText } from "./bundle.mjs";

/**
 * The portal (index.html) and the build (bundle.mjs) each turn a heading into
 * its text, one to give headings their ids in the browser, the other to check
 * links at build time. If they disagree, a link that passes the check lands
 * nowhere. This takes the portal's copy out of the page and runs both.
 */
function portalHeadingText() {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const start = html.indexOf("  function headingText(raw) {");
  assert.notEqual(start, -1, "index.html has no headingText()");
  const end = html.indexOf("\n  }\n", start);
  return new Function(`${html.slice(start, end + 4)}\nreturn headingText;`)();
}

const CASES = [
  "Plain heading",
  "Use <code>pnpm</code> here",
  "<<b>script>alert(1)",
  "a < b",
  "a <b",
  "Tom &amp; Jerry",
  "See [the guide](guide.md) and ![logo](logo.png)",
  "`<Button>`",
  "**Bold** and `code`",
];

test("the portal and the build turn every heading into the same text", () => {
  const portal = portalHeadingText();
  for (const heading of CASES) assert.equal(portal(heading), buildHeadingText(heading), heading);
});

test("headingText strips tags until none are left, keeping a lone bracket's text", () => {
  assert.equal(buildHeadingText("Use <code>pnpm</code> here"), "Use pnpm here");
  // A tag hidden inside another comes out whole, not as its leftover text.
  assert.equal(buildHeadingText("<<b>script>alert(1)"), "alert(1)");
  assert.equal(buildHeadingText("a < b"), "a  b");
});
