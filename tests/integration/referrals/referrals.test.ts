import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET } from "@/app/api/v1/(account)/referrals/route";
import { POST as claim } from "@/app/api/v1/(account)/referrals/claim/route";
import { getReferralsModule } from "@/backend/modules/referrals";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";
import { clearCookies, setCookie } from "../../support/stubs/next-headers";
import { createUser } from "../../support/users";

describe("referrals", () => {
    useTestDatabase();

    test("GET /referrals is 404 not-found with auth off", async () => {
        const response = await call<{ code: string }>(GET, { path: "/api/v1/referrals" });
        assert.equal(response.status, 404);
        assert.equal(response.body.code, "not-found");
    });

    test("POST /referrals/claim is 404 not-found with auth off", async () => {
        clearCookies();
        setCookie("jobak_ref", "SOMECODE");
        const response = await call<{ code: string }>(claim, { method: "POST", path: "/api/v1/referrals/claim" });
        assert.equal(response.status, 404);
        assert.equal(response.body.code, "not-found");
    });

    test("isolation: each user gets their own code", async () => {
        const a = await createUser("test:a");
        const b = await createUser("test:b");
        const referrals = getReferralsModule();
        const codeA = (await referrals.invite.execute(a)).code;
        assert.equal((await referrals.invite.execute(a)).code, codeA, "a user's code is stable");
        assert.notEqual((await referrals.invite.execute(b)).code, codeA);
    });
});
