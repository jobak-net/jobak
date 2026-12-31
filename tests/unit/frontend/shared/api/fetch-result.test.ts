import assert from "node:assert/strict";
import { test } from "node:test";

import { isWorthLogging, networkFailure } from "@/frontend/shared/api/fetch-result";

const failed = (status: number) => ({ kind: "failed" as const, status, code: "internal" as const, message: "" });

test("a 404 is an answer, not a failure worth logging", () => {
    assert.equal(isWorthLogging(failed(404)), false);
});

test("server errors and an unreachable backend are logged", () => {
    assert.equal(isWorthLogging(failed(500)), true);
    assert.equal(isWorthLogging(failed(503)), true);
    assert.equal(isWorthLogging(networkFailure()), true);
});
