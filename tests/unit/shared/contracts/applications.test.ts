import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { APPLICATION_STAGES, applicationApiPath, nextStage } from "@/shared/contracts/applications";

describe("application stages", () => {
    test("run from saved to closed, in that order", () => {
        assert.deepEqual([...APPLICATION_STAGES], ["saved", "applied", "interviewing", "offer", "closed"]);
    });

    test("nextStage moves one stage on", () => {
        assert.equal(nextStage("saved"), "applied");
        assert.equal(nextStage("offer"), "closed");
    });

    test("nextStage has nowhere to go after closed", () => {
        assert.equal(nextStage("closed"), null);
    });

    test("applicationApiPath encodes the job id", () => {
        assert.equal(applicationApiPath("a b"), "/api/v1/applications/a%20b");
    });
});
