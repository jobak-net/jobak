import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GET } from "@/app/api/v1/(public)/talent/route";
import { getPool } from "@/backend/shared/database";
import type { TalentCard } from "@/shared/contracts/talent";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";
import { createUser } from "../../support/users";

async function profile(userId: string, slug: string, isPublic: boolean): Promise<void> {
    await getPool().query(
        `INSERT INTO user_profiles (user_id, display_name, slug, is_public, published_at)
         VALUES ($1, $2, $3, $4, CASE WHEN $4 THEN now() END)`,
        [userId, `Person ${slug}`, slug, isPublic],
    );
}

describe("talent directory (public)", () => {
    useTestDatabase();

    test("GET /talent lists only published cards", async () => {
        await profile(await createUser("test:public"), "shown-person", true);
        await profile(await createUser("test:private"), "hidden-person", false);

        const response = await call<TalentCard[]>(GET, { path: "/api/v1/talent" });
        assert.equal(response.status, 200);
        assert.deepEqual(response.body.map((card) => card.slug), ["shown-person"]);
    });
});
