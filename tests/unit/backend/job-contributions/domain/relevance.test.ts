import assert from "node:assert/strict";
import { test } from "node:test";

import { sharesTitleWord } from "@/backend/modules/job-contributions/domain/relevance";

test("a job sharing a title word is kept", () => {
    assert.equal(sharesTitleWord("Full Stack Engineer", "Software Developer - Full Stack"), true);
    assert.equal(sharesTitleWord("Full Stack Developer", "Software Developer"), true);
});

test("full-stack and fullstack read as full stack", () => {
    assert.equal(sharesTitleWord("Full Stack Engineer", "Senior Fullstack Dev"), true);
    assert.equal(sharesTitleWord("Full Stack Engineer", "Full-Stack .NET"), true);
});

test("a job sharing no word is dropped", () => {
    assert.equal(sharesTitleWord("Full Stack Developer", "Data Scientist"), false);
});

test("seniority words and short words don't count", () => {
    assert.equal(sharesTitleWord("Senior Accountant", "Senior Nurse"), false);
    assert.equal(sharesTitleWord("IT Support Specialist", "IT Manager"), false);
});

test("case and punctuation don't matter", () => {
    assert.equal(sharesTitleWord("Back-End Engineer", "BACKEND (Node.js)"), true);
});

test("an Arabic search shares nothing with English titles", () => {
    assert.equal(sharesTitleWord("مطور ويب", "Web Developer"), false);
});
