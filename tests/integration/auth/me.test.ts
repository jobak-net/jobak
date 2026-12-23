import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET } from "@/app/api/v1/(account)/me/route";
import type { AccountStatus } from "@/shared/contracts/account";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";

describe("auth: GET /api/v1/me (auth off)", () => {
    useTestDatabase();

    test("GET /me answers the local owner", async () => {
        const response = await call<AccountStatus>(GET, { path: "/api/v1/me" });
        assert.equal(response.status, 200);
        assert.match(response.body.user.id, /^[0-9a-f-]{36}$/);
        assert.equal(response.body.user.email, null);
        assert.equal(response.body.onboarded, false);
    });

    test("the owner is created once", async () => {
        await call(GET, { path: "/api/v1/me" });
        await call(GET, { path: "/api/v1/me" });
        const { getPool } = await import("@/backend/shared/database");
        const result = await getPool().query("SELECT count(*)::int AS n FROM users WHERE external_id = 'local:owner'");
        assert.equal(result.rows[0].n, 1);
    });
});
