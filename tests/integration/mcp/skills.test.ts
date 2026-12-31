/**
 * The skill tools, in local mode: each returns its skill's latest released
 * SKILL.md from the skills repository (stubbed: no network) with Jobak's note.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { POST as mcp } from "@/app/api/mcp/route";
import { SKILL_TOOL_NOTE } from "@/backend/modules/mcp/tools/skill-tool";

import { useTestDatabase } from "../../support/database";
import { startGitHubSkillsStub } from "../../support/github-skills";
import { callTool } from "../../support/mcp";

const SKILLS = {
    "application-questions": { title: "Application questions", latest: "1.0.0", content: "# Application questions\nAnswer them like this." },
    "cover-letter": { title: "Cover letter", latest: "1.0.0", content: "# Cover letter\nWrite it like this." },
    "cv-review": { title: "CV review", latest: "1.0.0", content: "# CV review\nReview it like this." },
    "cv-tailor": { title: "CV tailor", latest: "1.0.0", content: "# CV tailor\nTailor it like this." },
    "email-hr": { title: "Email to HR", latest: "1.0.0", content: "# Email HR\nWrite to HR like this." },
};

const TOOLS: Array<[tool: string, skill: keyof typeof SKILLS]> = [
    ["application_questions_skill", "application-questions"],
    ["cover_letter_skill", "cover-letter"],
    ["cv_review_skill", "cv-review"],
    ["cv_tailor_skill", "cv-tailor"],
    ["hr_email_skill", "email-hr"],
];

describe("mcp skill tools", () => {
    useTestDatabase();
    let stub: { stop(): void };
    before(() => {
        stub = startGitHubSkillsStub(SKILLS);
    });
    after(() => stub.stop());

    test("each skill tool returns its released skill with the note", async () => {
        for (const [tool, skill] of TOOLS) {
            const result = await callTool(mcp, tool, {});
            assert.equal(result.refused, false, `${tool}: ${result.text}`);
            assert.equal(result.data.skill, skill);
            assert.equal(result.data.title, SKILLS[skill].title);
            assert.equal(result.data.version, "1.0.0");
            assert.equal(result.data.instructions, SKILLS[skill].content);
            assert.equal(result.data.jobak, SKILL_TOOL_NOTE);
        }
    });
});
