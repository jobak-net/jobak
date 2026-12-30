import assert from "node:assert/strict";
import { test } from "node:test";

import { MoveApplicationUseCase } from "@/backend/modules/applications/application/move-application.use-case";
import type { ApplicationRepository } from "@/backend/modules/applications/domain/application.repository";
import type { Application, ApplicationStage } from "@/shared/contracts/applications";

const CARD: Application = {
    jobId: "job-1",
    title: "Frontend Engineer",
    company: "Acme",
    location: "Cairo",
    link: "https://example.com/apply",
    stage: "applied",
    stageChangedAt: "2026-12-30T10:00:00.000Z",
    appliedAt: "2026-12-30T10:00:00.000Z",
};

test("move stores the stage it's given for that member and job, and answers with the stored card", async () => {
    const calls: [string, string, ApplicationStage][] = [];
    const repository: ApplicationRepository = {
        list: async () => [],
        move: async (userId, jobId, stage) => {
            calls.push([userId, jobId, stage]);
            return { ...CARD, stage };
        },
        remove: async () => {},
    };

    const card = await new MoveApplicationUseCase(repository).execute("user-1", "job-1", "interviewing");

    assert.deepEqual(calls, [["user-1", "job-1", "interviewing"]]);
    assert.equal(card.stage, "interviewing");
    assert.equal(card.title, "Frontend Engineer");
});
