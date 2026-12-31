import assert from "node:assert/strict";
import { test } from "node:test";

import { showsNoticeOn } from "@/frontend/modules/cookie-notice/lib/notice-placement";

test("the notice stays off onboarding, whose bottom bar holds the step's buttons", () => {
    assert.equal(showsNoticeOn("/onboarding"), false);
    assert.equal(showsNoticeOn("/onboarding/ai"), false);
});

test("the notice shows on every other page", () => {
    for (const path of ["/", "/jobs", "/privacy", "/dashboard", "/dashboard/onboarding-tips", "/onboardingx"]) {
        assert.equal(showsNoticeOn(path), true, path);
    }
});

test("with no path known yet, the notice shows", () => {
    assert.equal(showsNoticeOn(null), true);
});
