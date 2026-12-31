import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { POST as mcp } from "@/app/api/mcp/route";
import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import { GET as listJobs } from "@/app/api/v1/(jobs)/jobs/route";
import { POST as saveCv } from "@/app/api/v1/(account)/applicant/cvs/route";
import { PUT as setSavedAnswers } from "@/app/api/v1/(account)/applicant/saved-answers/route";
import { getApplicantModule } from "@/backend/modules/applicant";
import type { SavedCv } from "@/shared/contracts/applicant";
import type { Job } from "@/shared/contracts/jobs";
import { ERROR_MESSAGES } from "@/shared/errors";

import { useTestDatabase } from "../../support/database";
import { CV_TEXT, VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";
import { seedJob } from "../../support/jobs";
import { callTool, mcpRequest } from "../../support/mcp";
import { createUser } from "../../support/users";

const CV = { label: "Main CV", cv: { text: CV_TEXT, source: "text" as const } };
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

const preferences = () => call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });

describe("mcp", () => {
    useTestDatabase();

    test("tools/list names the twelve tools, and none takes a user id", async () => {
        const { status, result } = await mcpRequest(mcp, "tools/list");
        assert.equal(status, 200);
        const tools = result.tools as Array<{ name: string; inputSchema: { properties?: Record<string, unknown> } }>;
        assert.deepEqual(tools.map((t) => t.name).sort(), [
            "application_questions_skill", "bookmark_job", "cover_letter_skill", "cv_review_skill", "cv_tailor_skill",
            "get_job_preferences", "get_saved_cv", "hr_email_skill", "list_job_matches", "list_saved_answers",
            "list_saved_cvs", "refresh_job_matches",
        ]);
        for (const tool of tools) {
            const keys = Object.keys(tool.inputSchema.properties ?? {});
            assert.ok(!keys.some((k) => /^(userId|user_id|externalId)$/.test(k)), `${tool.name} takes a user id`);
        }
    });

    test("the skill tools take no input and change nothing", async () => {
        const { result } = await mcpRequest(mcp, "tools/list");
        const byName = new Map(
            (result.tools as Array<{ name: string; inputSchema: { properties?: object }; annotations: object }>).map((t) => [t.name, t]),
        );
        for (const name of [
            "application_questions_skill",
            "cover_letter_skill",
            "cv_review_skill",
            "cv_tailor_skill",
            "hr_email_skill",
        ]) {
            const tool = byName.get(name);
            assert.ok(tool, name);
            assert.deepEqual(Object.keys(tool.inputSchema.properties ?? {}), [], name);
            assert.deepEqual(tool.annotations, { readOnlyHint: true }, name);
        }
    });

    test("only bookmark_job changes data, and it says it destroys nothing", async () => {
        const { result } = await mcpRequest(mcp, "tools/list");
        const hints = Object.fromEntries(
            (result.tools as Array<{ name: string; annotations: Record<string, boolean> }>).map((t) => [t.name, t.annotations]),
        );
        assert.deepEqual(hints.bookmark_job, { readOnlyHint: false, destructiveHint: false, idempotentHint: true });
        for (const name of ["list_job_matches", "get_job_preferences", "list_saved_cvs", "get_saved_cv", "list_saved_answers"]) {
            assert.equal(hints[name]?.readOnlyHint, true, name);
        }
    });

    test("before preferences, list_job_matches is empty with a note", async () => {
        await seedJob({ title: "Senior Software Developer" });
        const matches = await callTool(mcp, "list_job_matches");
        assert.equal(matches.refused, false);
        assert.deepEqual(matches.data.jobs, []);
        assert.match(matches.data.note, /preferences/);

        const prefs = await callTool(mcp, "get_job_preferences");
        assert.equal(prefs.data.preferences, null);
    });

    test("before preferences, refresh_job_matches scores nothing", async () => {
        await seedJob({ title: "Senior Software Developer" });
        const refreshed = await callTool(mcp, "refresh_job_matches");
        assert.equal(refreshed.refused, false);
        assert.deepEqual(refreshed.data, { scored: 0, skipped: 0, remaining: false });
    });

    test("list_job_matches returns matches trimmed and honours limit", async () => {
        for (const title of ["Senior Software Developer", "Software Developer", "Lead Software Developer"]) {
            await seedJob({ title });
        }
        await preferences();

        const two = await callTool(mcp, "list_job_matches", { limit: 2 });
        assert.equal(two.data.jobs.length, 2);
        for (const job of two.data.jobs) assert.ok(!("description" in job), "no description in a match");
        assert.equal(two.data.note, undefined);

        // The file's database is shared by its tests: compare with the API's own list.
        const api = await call<Job[]>(listJobs, { path: "/api/v1/jobs" });
        assert.ok(api.body.length >= 3);
        const all = await callTool(mcp, "list_job_matches");
        assert.deepEqual(all.data.jobs.map((j: { id: string }) => j.id), api.body.map((j) => j.id), "same jobs, same order");
    });

    test("list_job_matches refuses limit 0 and 51", async () => {
        assert.equal((await callTool(mcp, "list_job_matches", { limit: 0 })).refused, true);
        assert.equal((await callTool(mcp, "list_job_matches", { limit: 51 })).refused, true);
    });

    test("bookmark_job sticks", async () => {
        const job = await seedJob({ title: "Senior Software Developer" });
        await preferences();

        const marked = await callTool(mcp, "bookmark_job", { jobId: job.id, bookmarked: true });
        assert.deepEqual(marked.data, { bookmarked: true });
        const listed = await callTool(mcp, "list_job_matches");
        assert.equal(listed.data.jobs.find((j: { id: string }) => j.id === job.id)?.bookmarked, true);
    });

    test("bookmark_job on an unknown job is a tool error", async () => {
        const result = await callTool(mcp, "bookmark_job", { jobId: UNKNOWN_ID, bookmarked: true });
        assert.equal(result.refused, true);
        assert.match(result.text, new RegExp(`^${ERROR_MESSAGES["not-found"]}`));
    });

    test("get_job_preferences returns what was saved", async () => {
        await preferences();
        const result = await callTool(mcp, "get_job_preferences");
        assert.deepEqual(result.data.preferences.jobTitles, VALID_PREFERENCES.jobTitles);
    });

    test("list_saved_cvs leaves out the text; get_saved_cv returns it", async () => {
        await preferences();
        const saved = await call<SavedCv>(saveCv, { method: "POST", path: "/api/v1/applicant/cvs", body: CV });

        const list = await callTool(mcp, "list_saved_cvs");
        assert.deepEqual(list.data.cvs.map((cv: { id: string }) => cv.id), [saved.body.id]);
        assert.ok(!("text" in list.data.cvs[0]), "no CV text in the list");

        const one = await callTool(mcp, "get_saved_cv", { id: saved.body.id });
        assert.equal(one.data.text, CV_TEXT);
    });

    test("list_saved_answers returns the saved answers, in order", async () => {
        await preferences();
        const savedAnswers = [
            { label: "Expected salary", answer: "30,000 EGP a month" },
            { label: "Notice period", answer: "One month" },
        ];
        await call(setSavedAnswers, { method: "PUT", path: "/api/v1/applicant/saved-answers", body: { savedAnswers } });

        const result = await callTool(mcp, "list_saved_answers");
        assert.equal(result.refused, false);
        assert.deepEqual(result.data, { savedAnswers });
    });

    test("get_saved_cv with another user's CV id is not found", async () => {
        const otherId = await createUser("user_other");
        const theirs = await getApplicantModule().saveCv.execute(otherId, { label: "Theirs", cv: { text: `Private. ${CV_TEXT}`, source: "text" } });

        const result = await callTool(mcp, "get_saved_cv", { id: theirs.id });
        assert.equal(result.refused, true);
        assert.ok(!result.text.includes("Private."), "nothing of their CV");
    });
});
