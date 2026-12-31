import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET } from "@/app/api/v1/(account)/applicant/route";
import { PUT as setSavedAnswers } from "@/app/api/v1/(account)/applicant/saved-answers/route";
import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import { getApplicantModule } from "@/backend/modules/applicant";
import type { ApplicantResponse, SavedAnswer } from "@/shared/contracts/applicant";

import { useTestDatabase } from "../../support/database";
import { VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";
import { createUser } from "../../support/users";

const PATH = "/api/v1/applicant/saved-answers";
const put = (savedAnswers: SavedAnswer[]) =>
    call<{ savedAnswers: SavedAnswer[]; code?: string }>(setSavedAnswers, { method: "PUT", path: PATH, body: { savedAnswers } });
const get = async () => (await call<ApplicantResponse>(GET, { path: "/api/v1/applicant" })).body;

/** PUT /api/v1/applicant/saved-answers, and the list in GET /api/v1/applicant. */
describe("saved answers", () => {
    useTestDatabase();

    test("before preferences there is nowhere to keep them: 404, and GET shows none", async () => {
        assert.equal((await put([{ label: "Expected salary", answer: "30,000 EGP" }])).status, 404);
        assert.deepEqual((await get()).savedAnswers, []);
    });

    test("keeps the answered ones, in order, and drops empty answers", async () => {
        await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });
        const saved = await put([
            { label: "Expected salary", answer: " 30,000 EGP a month " },
            { label: "Notice period", answer: "" },
            { label: "Work permit", answer: "Egyptian citizen" },
        ]);
        assert.equal(saved.status, 200);
        const expected = [
            { label: "Expected salary", answer: "30,000 EGP a month" },
            { label: "Work permit", answer: "Egyptian citizen" },
        ];
        assert.deepEqual(saved.body.savedAnswers, expected);
        assert.deepEqual((await get()).savedAnswers, expected);
    });

    test("an empty list clears them", async () => {
        await put([{ label: "Expected salary", answer: "30,000 EGP" }]);
        assert.equal((await put([])).status, 200);
        assert.deepEqual((await get()).savedAnswers, []);
    });

    test("duplicate labels are refused", async () => {
        const response = await put([
            { label: "Notice period", answer: "1 month" },
            { label: "notice period", answer: "2 months" },
        ]);
        assert.equal(response.status, 400);
    });

    test("another member's list is their own", async () => {
        await put([{ label: "Expected salary", answer: "30,000 EGP" }]);
        const other = await createUser(`saved-answers-other-${Date.now()}`);
        assert.deepEqual(await getApplicantModule().savedAnswers.execute(other), []);
    });
});
