import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET as listFields } from "@/app/api/v1/(jobs)/job-fields/route";
import { GET as searchTitles } from "@/app/api/v1/(jobs)/job-titles/route";
import type { JobField, JobTitleMatch } from "@/shared/contracts/job-catalogue";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";

describe("job catalogue", () => {
    useTestDatabase();

    test("GET /job-fields lists fields from the seed", async () => {
        const response = await call<JobField[]>(listFields, { path: "/api/v1/job-fields" });
        assert.equal(response.status, 200);
        assert.ok(response.body.length > 5, `only ${response.body.length} fields`);
    });

    test("GET /job-titles?q=developer finds seeded titles", async () => {
        const response = await call<JobTitleMatch[]>(searchTitles, { path: "/api/v1/job-titles?q=software%20developer" });
        assert.equal(response.status, 200);
        assert.ok(JSON.stringify(response.body).includes("Software Developer"), JSON.stringify(response.body).slice(0, 300));
    });

    test("a missing q is 400 validation", async () => {
        const response = await call<{ code: string }>(searchTitles, { path: "/api/v1/job-titles" });
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });
});
