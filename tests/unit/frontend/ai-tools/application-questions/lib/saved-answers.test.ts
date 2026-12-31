import assert from "node:assert/strict";
import { test } from "node:test";

import { keepAnswer, toSave, withSuggestions } from "@/frontend/modules/ai-tools/application-questions/lib/saved-answers";
import { SUGGESTED_ANSWER_LABELS } from "@/shared/contracts/applicant";

test("with nothing saved, the five suggestions come empty, in order", () => {
    assert.deepEqual(
        withSuggestions([]),
        SUGGESTED_ANSWER_LABELS.map((label) => ({ label, answer: "" })),
    );
});

test("a saved answer comes first, and its suggestion isn't repeated, whatever the case", () => {
    const list = withSuggestions([{ label: "notice period", answer: "1 month" }]);
    assert.deepEqual(list[0], { label: "notice period", answer: "1 month" });
    assert.equal(list.length, 5);
    assert.ok(!list.some((s) => s.label === "Notice period"));
});

test("keepAnswer replaces the answer of the same label, ignoring case and spaces", () => {
    const list = [{ label: "Expected salary", answer: "25,000 EGP" }];
    assert.deepEqual(keepAnswer(list, " EXPECTED salary ", "30,000 EGP"), [{ label: "Expected salary", answer: "30,000 EGP" }]);
});

test("keepAnswer appends a new label, cut to 120 characters", () => {
    assert.deepEqual(keepAnswer([], "Driving licence", "Yes, B"), [{ label: "Driving licence", answer: "Yes, B" }]);
    const kept = keepAnswer([], "x".repeat(200), "Yes");
    assert.equal(kept?.[0]?.label.length, 120);
});

test("keepAnswer refuses a 21st answered entry", () => {
    const full = Array.from({ length: 20 }, (_, i) => ({ label: `Fact ${i + 1}`, answer: "Yes" }));
    assert.equal(keepAnswer(full, "One more", "Yes"), null);
    // Filling an empty suggestion among twenty answered ones would also make 21.
    assert.equal(keepAnswer([...full, { label: "Notice period", answer: "" }], "Notice period", "1 month"), null);
    // Replacing one of the twenty is fine.
    assert.equal(keepAnswer(full, "Fact 3", "No")?.[2]?.answer, "No");
});

test("toSave trims and drops the blank answers", () => {
    assert.deepEqual(
        toSave([
            { label: " Expected salary ", answer: " 30,000 EGP " },
            { label: "Notice period", answer: "   " },
        ]),
        [{ label: "Expected salary", answer: "30,000 EGP" }],
    );
});
