import assert from "node:assert/strict";
import { test } from "node:test";

import { titleMatches } from "@/backend/modules/job-search/domain/title-match";

test("a posting whose title holds every word of the wanted title matches", () => {
    assert.equal(titleMatches("Frontend Engineer", "Frontend Engineer"), true);
    assert.equal(titleMatches("Senior Backend Engineer, Payments", "Backend Engineer"), true);
    assert.equal(titleMatches("Mobile Engineer (iOS)", "Mobile Engineer (iOS)"), true);
});

test("developer and engineer name the same role", () => {
    assert.equal(titleMatches("Frontend Developer", "Frontend Engineer"), true);
    assert.equal(titleMatches("Senior Backend Developer", "Backend Engineer"), true);
    assert.equal(titleMatches("React Native Developer", "React Native Engineer"), true);
    assert.equal(titleMatches("Software Engineer", "Software Developer"), true);
});

test("front end, back end and full stack match however they are written", () => {
    assert.equal(titleMatches("Front-End Engineer", "Frontend Engineer"), true);
    assert.equal(titleMatches("Front End Developer | Remote", "Frontend Engineer"), true);
    assert.equal(titleMatches("Back-end Developer", "Backend Engineer"), true);
    assert.equal(titleMatches("Full-Stack Developer", "Full Stack Engineer"), true);
    assert.equal(titleMatches("Middle Fullstack developer", "Full Stack Engineer"), true);
    assert.equal(titleMatches("Full Stack (Python & React) Developer", "Full Stack Engineer"), true);
});

test("a different role does not match", () => {
    assert.equal(titleMatches("Engineering Manager", "Backend Engineer"), false);
    assert.equal(titleMatches("Frontend Developer", "Backend Engineer"), false);
    assert.equal(titleMatches("Product Designer", "Frontend Engineer"), false);
    assert.equal(titleMatches("PHP (Laravel) developer", "Full Stack Engineer"), false);
    assert.equal(titleMatches("Frontend Engineer", ""), false);
});
