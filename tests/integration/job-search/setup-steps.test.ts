import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET as setupStep } from "@/app/api/v1/(account)/onboarding/setup-steps/[step]/route";
import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import type { SetupStepResult } from "@/shared/contracts/setup-steps";

import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";
import { seedJob } from "../../support/jobs";

describe("setup steps", () => {
    useTestDatabase();

    test("the search step counts with the scorer's rules: the dashboard's title match, no workplace as on-site", async () => {
        const saved = await call(savePreferences, {
            method: "PUT",
            path: "/api/v1/preferences",
            body: {
                ...VALID_PREFERENCES,
                jobTitles: ["Frontend Engineer"],
                location: { worldwide: false, countries: ["EG"] },
                workModes: ["remote", "on-site"],
            },
        });
        assert.equal(saved.status, 200);
        await seedJob({ title: "Front-End Developer" });
        await seedJob({ title: "Senior Frontend Developer", jobType: null });
        await seedJob({ title: "Frontend Developer", jobType: "hybrid" });
        await seedJob({ title: "Engineer" });
        await seedJob({ title: "Backend Developer" });

        const response = await call<SetupStepResult>(setupStep, {
            path: "/api/v1/onboarding/setup-steps/search",
            params: { step: "search" },
        });
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, {
            ok: true,
            step: "search",
            data: { total: 5, matchingTitles: 3, inLocations: 3, matching: 2 },
        });
    });
});
