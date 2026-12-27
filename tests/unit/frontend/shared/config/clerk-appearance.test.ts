import assert from "node:assert/strict";
import { test } from "node:test";

import { authFormAppearance } from "@/frontend/shared/config/clerk-appearance";

/*
 * Clerk reads these under `appearance.options`. Its old name, `layout`, is no
 * longer in the type at all, so settings left there are ignored without a word.
 */
test("the sign-in form's settings sit under options, where Clerk reads them", () => {
    assert.deepEqual(authFormAppearance.options, {
        logoPlacement: "none",
        socialButtonsPlacement: "bottom",
        socialButtonsVariant: "blockButton",
        unsafe_disableDevelopmentModeWarnings: true,
    });
    assert.equal("layout" in authFormAppearance, false);
});
