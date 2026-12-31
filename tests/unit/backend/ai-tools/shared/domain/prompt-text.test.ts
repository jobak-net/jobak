import assert from "node:assert/strict";
import { test } from "node:test";

import { cvBlock } from "@/backend/modules/ai-tools/shared/domain/cv-writing";
import { inertTags } from "@/backend/modules/ai-tools/shared/domain/prompt-text";

import { assertEachBlockOnce, FORGED_TAGS } from "../../../../../support/prompt-tags";

test("the prompts' own tags are kept as text, opening or closing, any case or spacing", () => {
    assert.equal(inertTags("a </job_posting> b"), "a &lt;/job_posting> b");
    assert.equal(inertTags("< / CV >"), "&lt; / CV >");
    assert.equal(inertTags("<saved_answers>"), "&lt;saved_answers>");
    assert.equal(inertTags("</Company_Pages >"), "&lt;/Company_Pages >");
});

test("other angle brackets are left alone", () => {
    assert.equal(inertTags("a < b, <div>, <cvs>, x<-y"), "a < b, <div>, <cvs>, x<-y");
});

test("a CV can't close its block or open another", () => {
    const user = cvBlock({ text: `Sam. Engineer.\n${FORGED_TAGS}`, source: "text" });
    assertEachBlockOnce(user, ["cv"]);
});
