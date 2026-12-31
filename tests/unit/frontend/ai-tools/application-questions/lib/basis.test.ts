import assert from "node:assert/strict";
import { test } from "node:test";

import { drawnFrom } from "@/frontend/modules/ai-tools/application-questions/lib/basis";

test("names where an answer came from, in plain words", () => {
    assert.equal(drawnFrom(["cv"]), "Drawn from your CV.");
    assert.equal(drawnFrom(["cv", "posting"]), "Drawn from your CV and the posting.");
    assert.equal(drawnFrom(["cv", "saved", "posting"]), "Drawn from your CV, your saved answers and the posting.");
});

test("an answer without a basis gets no line", () => {
    assert.equal(drawnFrom([]), null);
});
