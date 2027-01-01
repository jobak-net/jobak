import assert from "node:assert/strict";
import { test } from "node:test";

import { titleMatches } from "@/backend/modules/job-search/domain/title-match";

import { TITLE_MATCH_CASES } from "../../../../support/title-match-cases";

for (const { rule, cases } of TITLE_MATCH_CASES) {
    test(rule, () => {
        for (const [jobTitle, wanted, matches] of cases) {
            assert.equal(titleMatches(jobTitle, wanted), matches, `"${jobTitle}" as "${wanted}"`);
        }
    });
}
