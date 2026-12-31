import assert from "node:assert/strict";
import { test } from "node:test";

import { newQuestion, questionProblems, toFormQuestions, type DraftQuestion } from "@/frontend/modules/ai-tools/application-questions/lib/questions";

const draft = (text: string, wordLimit = ""): DraftQuestion => ({ ...newQuestion(), text, wordLimit });

test("each new question has its own id and starts empty", () => {
    const a = newQuestion();
    const b = newQuestion();
    assert.notEqual(a.id, b.id);
    assert.deepEqual({ text: a.text, wordLimit: a.wordLimit }, { text: "", wordLimit: "" });
});

test("blank questions are dropped and the text trimmed", () => {
    assert.deepEqual(toFormQuestions([draft("  Why us?  "), draft("   "), draft("Salary?")]), [{ text: "Why us?" }, { text: "Salary?" }]);
});

test("a whole-number word limit is kept; anything else is left out", () => {
    assert.deepEqual(toFormQuestions([draft("Why us?", "150")]), [{ text: "Why us?", wordLimit: 150 }]);
    assert.deepEqual(toFormQuestions([draft("Why us?", " 80 ")]), [{ text: "Why us?", wordLimit: 80 }]);
    assert.deepEqual(toFormQuestions([draft("Why us?", "abc")]), [{ text: "Why us?" }]);
    assert.deepEqual(toFormQuestions([draft("Why us?", "")]), [{ text: "Why us?" }]);
    assert.deepEqual(toFormQuestions([draft("Why us?", "12.5")]), [{ text: "Why us?" }]);
});

test("no question filled in is a problem", () => {
    assert.equal(questionProblems([draft(""), draft("  ")]).length, 1);
});

test("a question under 3 characters, or a limit under 10, is a problem", () => {
    assert.equal(questionProblems([draft("Hi")]).length, 1);
    assert.equal(questionProblems([draft("Why us?", "9")]).length, 1);
    assert.equal(questionProblems([draft("Why us?", "501")]).length, 1);
    assert.deepEqual(questionProblems([draft("Why us?", "10"), draft("")]), []);
});
