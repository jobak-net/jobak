import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { POST as refresh } from "@/app/api/v1/(jobs)/matches/refresh/route";
import { GET as listJobs } from "@/app/api/v1/(jobs)/jobs/route";
import { PUT as bookmark } from "@/app/api/v1/(jobs)/jobs/[jobId]/bookmark/route";
import { GET as getMe } from "@/app/api/v1/(account)/me/route";
import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import { PgAiSettingsRepository } from "@/backend/modules/integrations/ai/infrastructure/pg-ai-settings.repository";
import { encryptSecret } from "@/backend/shared/crypto";
import { getPool } from "@/backend/shared/database";
import type { AccountStatus } from "@/shared/contracts/account";
import type { Job } from "@/shared/contracts/jobs";
import type { MatchesRefreshResult } from "@/shared/contracts/matches";

import { scoreEveryJob, startGroqStub } from "../../support/ai-provider-stub";
import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";
import { seedJob } from "../../support/jobs";

const PATH = "/api/v1/matches/refresh";
// A made-up key; the stub answers instead of Groq. gitleaks:allow
const STUB_KEY = "gsk-test-stub-key"; // gitleaks:allow

describe("matches: refresh (scoring with the member's own key)", () => {
    useTestDatabase();
    let stub: { stop(): void; calls(): number } | undefined;
    let ownerId = "";

    afterEach(async () => {
        stub?.stop();
        stub = undefined;
        // Each test starts from an empty pool, no scores and a fresh "matches.refresh" budget.
        await getPool().query("DELETE FROM rate_limits");
        await getPool().query("DELETE FROM user_job_matches");
        await getPool().query("DELETE FROM jobs");
    });

    async function owner(): Promise<string> {
        if (!ownerId) ownerId = (await call<AccountStatus>(getMe, { path: "/api/v1/me" })).body.user.id;
        return ownerId;
    }

    async function withPreferences(): Promise<void> {
        await owner();
        await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });
    }

    async function withKey(): Promise<void> {
        await new PgAiSettingsRepository().saveKey(await owner(), "groq", await encryptSecret(STUB_KEY), null);
    }

    /** `n` jobs whose title matches VALID_PREFERENCES ("Software Developer"). */
    async function matchingJobs(n: number) {
        return Promise.all(Array.from({ length: n }, (_, i) => seedJob({ title: `Software Developer ${i + 1}` })));
    }

    const doRefresh = () => call<MatchesRefreshResult & { code?: string }>(refresh, { method: "POST", path: PATH });

    async function scoredCount(): Promise<number> {
        const rows = await getPool().query("SELECT 1 FROM user_job_matches WHERE scored_at IS NOT NULL");
        return rows.rowCount ?? 0;
    }

    test("before preferences, refresh scores nothing and calls no AI", async () => {
        await owner();
        await getPool().query("DELETE FROM user_preferences");
        stub = startGroqStub(scoreEveryJob(80));
        await matchingJobs(2);
        const response = await doRefresh();
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, { scored: 0, skipped: 0, remaining: false });
        assert.equal(stub.calls(), 0);
    });

    test("with candidates but no AI key, refresh is ai-not-connected", async () => {
        await withPreferences();
        await getPool().query("UPDATE user_preferences SET ai_providers = '{}', ai_keys_encrypted = '{}'::jsonb");
        await matchingJobs(1);
        const response = await doRefresh();
        assert.equal(response.status, 409);
        assert.equal(response.body.code, "ai-not-connected");
    });

    test("refresh scores the candidates, keeps a bookmark, and a second refresh calls no AI", async () => {
        await withPreferences();
        await withKey();
        const [first, second] = await matchingJobs(2);
        await call(bookmark, {
            method: "PUT",
            path: `/api/v1/jobs/${first!.id}/bookmark`,
            params: { jobId: first!.id },
            body: { bookmarked: true },
        });
        stub = startGroqStub(scoreEveryJob(82));

        const response = await doRefresh();
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, { scored: 2, skipped: 0, remaining: false });

        const jobs = (await call<Job[]>(listJobs, { path: "/api/v1/jobs" })).body;
        for (const id of [first!.id, second!.id]) assert.equal(jobs.find((j) => j.id === id)?.score, 82);
        assert.equal(jobs.find((j) => j.id === first!.id)?.bookmarked, true, "the bookmark survives scoring");

        const calls = stub.calls();
        const again = await doRefresh();
        assert.deepEqual(again.body, { scored: 0, skipped: 0, remaining: false });
        assert.equal(stub.calls(), calls, "nothing left to score, so no AI call");
    });

    test("sixteen candidates take two AI calls", async () => {
        await withPreferences();
        await withKey();
        await matchingJobs(16);
        stub = startGroqStub(scoreEveryJob(70));
        const response = await doRefresh();
        assert.deepEqual(response.body, { scored: 16, skipped: 0, remaining: false });
        assert.equal(stub.calls(), 2);
    });

    test("an unreadable reply is skipped, not fatal", async () => {
        await withPreferences();
        await withKey();
        await matchingJobs(2);
        stub = startGroqStub(() => "not json");
        const response = await doRefresh();
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, { scored: 0, skipped: 2, remaining: true });
        assert.equal(await scoredCount(), 0);
    });

    test("a provider failure after one batch keeps that batch's scores", async () => {
        await withPreferences();
        await withKey();
        await matchingJobs(16);
        const scoreOne = scoreEveryJob(75);
        let n = 0;
        stub = startGroqStub((body) => (++n === 1 ? scoreOne(body) : { status: 429 }));
        const response = await doRefresh();
        assert.equal(response.status, 429);
        assert.equal(response.body.code, "ai-provider-limited");
        assert.equal(await scoredCount(), 15);
    });
});
