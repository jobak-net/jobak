import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET as getMe } from "@/app/api/v1/(account)/me/route";
import { POST as completeOnboarding } from "@/app/api/v1/(account)/onboarding/route";
import { GET, PUT } from "@/app/api/v1/(account)/preferences/route";
import { getPreferencesModule } from "@/backend/modules/preferences";
import type { AccountStatus } from "@/shared/contracts/account";
import type { PreferencesSaveResult, SavedPreferencesResponse } from "@/shared/contracts/preferences";

import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";
import { resetRevalidations, revalidations } from "../../support/stubs/next-cache";
import { createUser } from "../../support/users";

const PATH = "/api/v1/preferences";

describe("preferences", () => {
    useTestDatabase();

    test("PUT then GET round-trips", async () => {
        const saved = await call<PreferencesSaveResult>(PUT, { method: "PUT", path: PATH, body: VALID_PREFERENCES });
        assert.equal(saved.status, 200);
        assert.equal(saved.body.ok, true);

        const read = await call<SavedPreferencesResponse>(GET, { path: PATH });
        assert.equal(read.status, 200);
        assert.deepEqual(read.body.preferences, VALID_PREFERENCES);
    });

    test("PUT revalidates the dashboard", async () => {
        resetRevalidations();
        await call(PUT, { method: "PUT", path: PATH, body: VALID_PREFERENCES });
        assert.deepEqual(revalidations(), [{ path: "/dashboard", type: "layout" }]);
    });

    test("a bad location shape is 400 validation", async () => {
        const response = await call<{ code: string }>(PUT, {
            method: "PUT",
            path: PATH,
            body: { ...VALID_PREFERENCES, location: "Egypt" },
        });
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });

    test("an incomplete location is refused at its step, and nothing is saved", async () => {
        const before = await call<SavedPreferencesResponse>(GET, { path: PATH });
        const response = await call<PreferencesSaveResult>(PUT, {
            method: "PUT",
            path: PATH,
            body: { ...VALID_PREFERENCES, location: { worldwide: false, countries: [] } },
        });
        assert.equal(response.status, 200);
        assert.equal(response.body.ok, false);
        assert.equal(response.body.ok === false && response.body.stepId, "location");
        assert.deepEqual((await call<SavedPreferencesResponse>(GET, { path: PATH })).body, before.body);
    });

    test("a title outside the catalogue is refused", async () => {
        const response = await call<PreferencesSaveResult>(PUT, {
            method: "PUT",
            path: PATH,
            body: { ...VALID_PREFERENCES, jobTitles: ["Chief Vibes Officer"] },
        });
        assert.equal(response.body.ok, false);
        assert.equal(response.body.ok === false && response.body.stepId, "titles");
    });

    test("POST /onboarding completes onboarding", async () => {
        const response = await call<PreferencesSaveResult>(completeOnboarding, {
            method: "POST",
            path: "/api/v1/onboarding",
            body: VALID_PREFERENCES,
        });
        assert.equal(response.body.ok, true);
        const me = await call<AccountStatus>(getMe, { path: "/api/v1/me" });
        assert.equal(me.body.onboarded, true);
    });

    test("isolation: one user's preferences are not another's", async () => {
        const a = await createUser("test:a");
        const b = await createUser("test:b");
        const preferences = getPreferencesModule();
        await preferences.update.execute(a, { ...VALID_PREFERENCES, keywords: ["only-a"] });

        assert.deepEqual((await preferences.get.execute(a))?.keywords, ["only-a"]);
        assert.equal(await preferences.get.execute(b), null);
    });
});
