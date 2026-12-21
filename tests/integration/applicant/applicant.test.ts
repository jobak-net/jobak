import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET } from "@/app/api/v1/(account)/applicant/route";
import { POST as saveCv } from "@/app/api/v1/(account)/applicant/cvs/route";
import { DELETE as deleteCv } from "@/app/api/v1/(account)/applicant/cvs/[id]/route";
import { PUT as setName } from "@/app/api/v1/(account)/applicant/name/route";
import { PUT as savePreferences } from "@/app/api/v1/(account)/preferences/route";
import { getApplicantModule } from "@/backend/modules/applicant";
import { NotFoundError } from "@/backend/shared/exceptions";
import type { ApplicantResponse, SavedCv } from "@/shared/contracts/applicant";

import { useTestDatabase } from "../../support/database";
import { CV_TEXT, VALID_PREFERENCES } from "../../support/fixtures";
import { call } from "../../support/http";
import { createUser } from "../../support/users";

const CV = { label: "Main CV", cv: { text: CV_TEXT, source: "text" as const } };

describe("applicant", () => {
    useTestDatabase();

    test("PUT name, POST cv, GET applicant shows both", async () => {
        // The name is kept on the preferences row, which onboarding creates.
        await call(savePreferences, { method: "PUT", path: "/api/v1/preferences", body: VALID_PREFERENCES });
        assert.equal((await call(setName, { method: "PUT", path: "/api/v1/applicant/name", body: { name: "Sam Doe" } })).status, 200);
        const saved = await call<SavedCv>(saveCv, { method: "POST", path: "/api/v1/applicant/cvs", body: CV });
        assert.equal(saved.status, 200);

        const applicant = await call<ApplicantResponse>(GET, { path: "/api/v1/applicant" });
        assert.equal(applicant.body.name, "Sam Doe");
        assert.deepEqual(applicant.body.cvs.map((cv) => cv.id), [saved.body.id]);
        assert.equal(applicant.body.cvs[0]!.text, CV_TEXT);
    });

    test("DELETE cv removes it", async () => {
        const saved = await call<SavedCv>(saveCv, { method: "POST", path: "/api/v1/applicant/cvs", body: CV });
        const path = `/api/v1/applicant/cvs/${saved.body.id}`;
        assert.equal((await call(deleteCv, { method: "DELETE", path, params: { id: saved.body.id } })).status, 200);
        const applicant = await call<ApplicantResponse>(GET, { path: "/api/v1/applicant" });
        assert.ok(!applicant.body.cvs.some((cv) => cv.id === saved.body.id));
    });

    test("a name before any preferences is 404 not-found", async () => {
        const fresh = await createUser("test:fresh");
        await assert.rejects(getApplicantModule().setName.execute(fresh, "Sam"), NotFoundError);
    });

    test("an empty name is 400 validation", async () => {
        const response = await call<{ code: string }>(setName, { method: "PUT", path: "/api/v1/applicant/name", body: { name: "  " } });
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });

    test("a CV id that isn't a uuid is 400 validation", async () => {
        const response = await call<{ code: string }>(deleteCv, { method: "DELETE", path: "/api/v1/applicant/cvs/nope", params: { id: "nope" } });
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });

    test("isolation: one user can't delete another's CV", async () => {
        const a = await createUser("test:a");
        const b = await createUser("test:b");
        const applicant = getApplicantModule();
        const cv = await applicant.saveCv.execute(a, CV);

        await assert.rejects(applicant.deleteCv.execute(b, cv.id), NotFoundError);
        assert.deepEqual((await applicant.get.execute(a)).cvs.map((saved) => saved.id), [cv.id]);
        assert.deepEqual((await applicant.get.execute(b)).cvs, []);
    });
});
