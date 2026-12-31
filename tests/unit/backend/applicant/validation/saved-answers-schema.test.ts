import assert from "node:assert/strict";
import { test } from "node:test";

import { savedAnswersSchema } from "@/backend/modules/applicant/validation/saved-answers-schema";

const entry = (label: string, answer = "x") => ({ label, answer });
const parse = (savedAnswers: unknown[]) => savedAnswersSchema.safeParse({ savedAnswers });

test("takes up to 20 saved answers", () => {
    assert.ok(parse(Array.from({ length: 20 }, (_, i) => entry(`Fact ${i}`))).success);
    assert.ok(!parse(Array.from({ length: 21 }, (_, i) => entry(`Fact ${i}`))).success);
});

test("bounds the label and the answer", () => {
    assert.ok(!parse([entry("a".repeat(121))]).success);
    assert.ok(!parse([entry("Salary", "a".repeat(501))]).success);
    assert.ok(!parse([entry("   ")]).success);
});

test("labels are unique, ignoring case and spaces", () => {
    assert.ok(!parse([entry("Notice period"), entry(" notice PERIOD ")]).success);
});

test("trims labels and accepts an empty answer", () => {
    const result = parse([entry("  Notice period  ", "")]);
    assert.ok(result.success);
    assert.deepEqual(result.data.savedAnswers, [{ label: "Notice period", answer: "" }]);
});
