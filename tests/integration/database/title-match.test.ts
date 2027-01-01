import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { titleMatches } from "@/backend/modules/job-search/domain/title-match";
import { getPool } from "@/backend/shared/database";

import { useTestDatabase } from "../../support/database";
import { TITLE_MATCH_CASES } from "../../support/title-match-cases";

/**
 * 039: `job_title_matches(title, wanted)` is the dashboard's title rule in SQL,
 * for the scorer, the bell and the setup counts. It must give the TypeScript
 * rule's answer on every shared case.
 */
describe("job_title_matches (039)", () => {
    useTestDatabase();

    for (const { rule, cases } of TITLE_MATCH_CASES) {
        test(rule, async () => {
            for (const [jobTitle, wanted, matches] of cases) {
                const { rows } = await getPool().query<{ ok: boolean }>("SELECT job_title_matches($1, $2) AS ok", [
                    jobTitle,
                    wanted,
                ]);
                assert.equal(rows[0]!.ok, titleMatches(jobTitle, wanted), `SQL and TypeScript differ on "${jobTitle}" as "${wanted}"`);
                assert.equal(rows[0]!.ok, matches, `"${jobTitle}" as "${wanted}"`);
            }
        });
    }

    test("a null title or wanted title is no match", async () => {
        const { rows } = await getPool().query<{ a: boolean; b: boolean }>(
            "SELECT job_title_matches(NULL, 'Frontend Engineer') AS a, job_title_matches('Frontend Engineer', NULL) AS b",
        );
        assert.deepEqual(rows[0], { a: false, b: false });
    });
});
