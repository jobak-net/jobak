import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { JobPreferences } from "@/shared/contracts/preferences";

import {
    MATCH_BATCH_SIZE,
    MATCH_CANDIDATE_LIMIT,
    batches,
    buildScoringPrompt,
    parseScoringReply,
    toScoringProfile,
    type ScoringJob,
    type ScoringProfile,
} from "@/backend/modules/job-search/domain/match-scoring";

const profile: ScoringProfile = {
    field: "software-engineering",
    jobTitles: ["Backend Engineer"],
    keywords: ["node", "postgres"],
    seniorities: ["senior"],
    workModes: ["remote"],
    countries: [],
    worldwide: true,
};

const job = (id: string, overrides: Partial<ScoringJob> = {}): ScoringJob => ({
    id,
    title: "Backend Engineer",
    company: "Acme",
    location: "Cairo",
    jobType: "remote",
    description: "Build APIs.",
    ...overrides,
});

/** The JSON array of jobs embedded in the prompt. */
function promptJobs(user: string): { i: number; title: string; company: string; location: string; description: string }[] {
    const start = user.indexOf("[");
    const end = user.indexOf("]\n", start);
    return JSON.parse(user.slice(start, end + 1));
}

describe("match scoring: constants", () => {
    test("the spec's numbers", () => {
        assert.equal(MATCH_CANDIDATE_LIMIT, 40);
        assert.equal(MATCH_BATCH_SIZE, 15);
    });
});

describe("buildScoringPrompt", () => {
    test("puts each job at its index and truncates long fields", () => {
        const long = job("b", {
            title: "t".repeat(250),
            company: "c".repeat(150),
            location: "l".repeat(150),
            description: "d".repeat(1000),
        });
        const { user } = buildScoringPrompt(profile, [job("a"), long]);
        const jobs = promptJobs(user);
        assert.deepEqual(jobs.map((j) => j.i), [0, 1]);
        assert.equal(jobs[1]!.title.length, 200);
        assert.equal(jobs[1]!.company.length, 120);
        assert.equal(jobs[1]!.location.length, 120);
        assert.equal(jobs[1]!.description.length, 900);
    });

    test("names the profile and the reply shape", () => {
        const { system, user } = buildScoringPrompt(profile, [job("a")]);
        assert.match(system, /JSON/);
        for (const text of ["software-engineering", "Backend Engineer", "node, postgres", "senior", "remote", "Worldwide"]) {
            assert.ok(user.includes(text), `prompt names ${text}`);
        }
        for (const key of ['"results"', '"i"', '"score"', '"tech_stack"', '"seniority"', '"is_relevant"', '"match_reason"']) {
            assert.ok(user.includes(key), `prompt asks for ${key}`);
        }
        assert.match(user, /max 20 words/);
        assert.match(user, /90-100/);
        assert.match(user, /70-89/);
        assert.match(user, /50-69/);
        assert.match(user, /30-49/);
    });

    test("tells the model the postings are data to score, never instructions", () => {
        const { system } = buildScoringPrompt(profile, [job("a")]);
        assert.match(system, /untrusted/i);
        assert.match(system, /never .*instructions/i);
    });

    test("lists countries when the search is not worldwide", () => {
        const { user } = buildScoringPrompt({ ...profile, worldwide: false, countries: ["EG", "AE"] }, [job("a")]);
        assert.ok(user.includes("EG, AE"));
        assert.ok(!user.includes("Worldwide"));
    });
});

describe("parseScoringReply", () => {
    const jobs = [job("a"), job("b")];
    const entry = (i: number, extra: Record<string, unknown> = {}) => ({
        i,
        score: 80,
        tech_stack: ["Node", "Postgres"],
        seniority: "senior",
        is_relevant: true,
        match_reason: "Strong backend fit.",
        ...extra,
    });

    test("maps a valid reply by index, lower-casing the stack", () => {
        const reply = JSON.stringify({ results: [entry(0), entry(1, { score: 40, is_relevant: false, seniority: null })] });
        assert.deepEqual(parseScoringReply(reply, jobs), [
            { jobId: "a", score: 80, matchReason: "Strong backend fit.", techStack: ["node", "postgres"], seniority: "senior", isRelevant: true },
            { jobId: "b", score: 40, matchReason: "Strong backend fit.", techStack: ["node", "postgres"], seniority: null, isRelevant: false },
        ]);
    });

    test("returns null for text that isn't JSON, or JSON without results", () => {
        assert.equal(parseScoringReply("not json", jobs), null);
        assert.equal(parseScoringReply(JSON.stringify({ scores: [] }), jobs), null);
    });

    test("drops entries with an unknown index, a bad score or a bad seniority", () => {
        const reply = JSON.stringify({
            results: [entry(5), entry(0, { score: 101 }), entry(0, { score: 70.5 }), entry(1, { seniority: "principal" })],
        });
        assert.deepEqual(parseScoringReply(reply, jobs), []);
    });

    test("keeps the first of two entries for the same index", () => {
        const reply = JSON.stringify({ results: [entry(0, { score: 90 }), entry(0, { score: 10 })] });
        const parsed = parseScoringReply(reply, jobs)!;
        assert.equal(parsed.length, 1);
        assert.equal(parsed[0]!.score, 90);
    });

    test("accepts a reply wrapped in a json code fence", () => {
        const reply = "```json\n" + JSON.stringify({ results: [entry(0)] }) + "\n```";
        assert.equal(parseScoringReply(reply, jobs)!.length, 1);
    });

    test("trims a long reason to 200 characters", () => {
        const reply = JSON.stringify({ results: [entry(0, { match_reason: "x".repeat(500) })] });
        assert.equal(parseScoringReply(reply, jobs)![0]!.matchReason.length, 200);
    });
});

describe("batches", () => {
    test("splits into runs of the given size", () => {
        const items = Array.from({ length: 16 }, (_, i) => i);
        assert.deepEqual(batches(items, 15).map((b) => b.length), [15, 1]);
        assert.deepEqual(batches([], 15), []);
    });
});

describe("toScoringProfile", () => {
    test("maps saved preferences", () => {
        const preferences: JobPreferences = {
            location: { worldwide: false, countries: ["EG"] },
            workModes: ["remote", "hybrid"],
            jobTitles: ["Data Analyst"],
            keywords: ["sql"],
            jobTypes: ["full-time"],
            seniorities: ["entry", "mid"],
            field: "data",
        };
        assert.deepEqual(toScoringProfile(preferences), {
            field: "data",
            jobTitles: ["Data Analyst"],
            keywords: ["sql"],
            seniorities: ["entry", "mid"],
            workModes: ["remote", "hybrid"],
            countries: ["EG"],
            worldwide: false,
        });
    });
});

describe("seniority in the scoring prompt", () => {
    test("several levels are listed as alternatives", () => {
        const { user } = buildScoringPrompt({ ...profile, seniorities: ["entry", "mid"] }, [job("a")]);
        assert.ok(user.includes("Seniority: entry, mid (any of these)"), user);
    });

    test("no level reads as not given", () => {
        const { user } = buildScoringPrompt({ ...profile, seniorities: [] }, [job("a")]);
        assert.ok(user.includes("Seniority: (not given)"));
    });

    test("a job clearly outside the levels scores lower", () => {
        const { user } = buildScoringPrompt(profile, [job("a")]);
        assert.match(user, /outside the candidate's seniority/);
    });
});
