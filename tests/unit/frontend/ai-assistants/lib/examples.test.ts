import assert from "node:assert/strict";
import { test } from "node:test";

import { EXAMPLE_REQUESTS, exampleCalls, toolSummary } from "@/frontend/modules/ai-assistants/lib/examples";
import type { AiAssistantTool } from "@/shared/contracts/ai-assistants";

const tool = (name: string, title: string, description = "For the assistant."): AiAssistantTool => ({
    name,
    title,
    description,
    readOnly: true,
    group: "writing",
});

test("a known tool gets a plain summary for people, not the description written for the assistant", () => {
    assert.equal(toolSummary(tool("cv_review_skill", "CV review method", "Call it first whenever…")), "Jobak's method for scoring and improving your CV.");
});

test("a tool the page doesn't know keeps the server's description", () => {
    assert.equal(toolSummary(tool("new_tool", "New tool", "Does a new thing.")), "Does a new thing.");
});

test("an example's calls are the server's tool titles, in the example's order", () => {
    const review = EXAMPLE_REQUESTS.find((e) => e.id === "review")!;
    const tools = [tool("get_saved_cv", "Read a saved CV"), tool("cv_review_skill", "CV review method"), tool("list_saved_cvs", "List saved CVs")];
    assert.deepEqual(exampleCalls(review, tools), ["CV review method", "List saved CVs", "Read a saved CV"]);
});

test("a call to a tool the server doesn't offer is left out", () => {
    const review = EXAMPLE_REQUESTS.find((e) => e.id === "review")!;
    assert.deepEqual(exampleCalls(review, [tool("get_saved_cv", "Read a saved CV")]), ["Read a saved CV"]);
});

test("the form-questions example reads the saved answers and the CV", () => {
    const questions = EXAMPLE_REQUESTS.find((e) => e.id === "questions")!;
    assert.deepEqual(questions.tools, ["application_questions_skill", "list_saved_answers", "list_saved_cvs", "get_saved_cv"]);
    assert.equal(toolSummary(tool("list_saved_answers", "List saved answers", "For the assistant.")), "Your saved answers for forms: salary, notice period and the like.");
});

test("every example uses a writing method, the tools that work today", () => {
    for (const example of EXAMPLE_REQUESTS) assert.match(example.tools[0]!, /_skill$/, example.id);
});
