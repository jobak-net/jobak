import assert from "node:assert/strict";
import { test } from "node:test";

import { readSkill, SKILL_TOOL_NOTE } from "@/backend/modules/mcp/tools/skill-tool";
import { NotFoundError } from "@/backend/shared/exceptions";

test("readSkill asks for the latest version and returns it as written, with the Jobak note", async () => {
    const calls: string[] = [];
    const skills = {
        list: {
            execute: async (s: string) => {
                calls.push(`list ${s}`);
                return { skill: s, title: "Cover letter", description: "", latest: "1.2.0", versions: [] };
            },
        },
        get: {
            execute: async (s: string, v: string) => {
                calls.push(`get ${s} ${v}`);
                return { skill: s, version: v, content: "# Skill\nbody" };
            },
        },
    };
    const result = await readSkill("cover-letter", skills);
    assert.deepEqual(calls, ["list cover-letter", "get cover-letter 1.2.0"]);
    assert.deepEqual(result, {
        skill: "cover-letter",
        title: "Cover letter",
        version: "1.2.0",
        jobak: SKILL_TOOL_NOTE,
        instructions: "# Skill\nbody",
    });
});

test("readSkill lets a NotFoundError through", async () => {
    const skills = {
        list: { execute: async () => { throw new NotFoundError('No skill "x"'); } },
        get: { execute: async () => { throw new Error("not called"); } },
    };
    await assert.rejects(readSkill("x", skills), NotFoundError);
});

test("the note sends the assistant to the saved CV and preferences", () => {
    for (const name of ["list_saved_cvs", "get_saved_cv", "get_job_preferences", "list_saved_answers"]) {
        assert.ok(SKILL_TOOL_NOTE.includes(name), name);
    }
});
