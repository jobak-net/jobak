import assert from "node:assert/strict";
import { test } from "node:test";

import { copyText } from "@/frontend/modules/ai-assistants/lib/copy-text";

test("no clipboard (a plain-http page on a LAN): false, no throw", async () => {
    assert.equal(await copyText("x", undefined), false);
});

test("a clipboard that refuses: false, no throw", async () => {
    assert.equal(await copyText("x", { writeText: async () => { throw new Error("denied"); } }), false);
});

test("a clipboard that accepts: true, with the text", async () => {
    let written = "";
    assert.equal(await copyText("x", { writeText: async (text: string) => { written = text; } }), true);
    assert.equal(written, "x");
});
