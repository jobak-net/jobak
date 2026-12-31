import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { JobCard } from "@/frontend/modules/job-board/components/job-card";
import type { PublicJobCard } from "@/shared/contracts/job-board";

const card: PublicJobCard = {
    slug: "full-stack-acme-1234",
    title: "Full Stack Developer",
    company: "Acme",
    location: "Cairo, Egypt",
    workplace: "onsite",
    salary: null,
    postedAt: null,
    tags: [],
    foundByMember: false,
};

test("a job a member found says so", () => {
    assert.match(renderToStaticMarkup(createElement(JobCard, { job: { ...card, foundByMember: true } })), /Found by a member/);
});

test("a collected job doesn't", () => {
    assert.doesNotMatch(renderToStaticMarkup(createElement(JobCard, { job: card })), /Found by a member/);
});
