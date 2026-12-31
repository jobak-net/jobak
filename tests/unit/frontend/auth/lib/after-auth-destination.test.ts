import assert from "node:assert/strict";
import { test } from "node:test";

import { afterAuthDestination } from "@/frontend/modules/auth/lib/after-auth-destination";

const ORIGIN = "https://jobak.net";
const from = (search: string) => afterAuthDestination(search, ORIGIN);

test("with no redirect_url, a signed-in visitor goes to the dashboard", () => {
    assert.equal(from(""), "/dashboard");
});

test("a redirect_url on this site is followed, as a path", () => {
    assert.equal(from("?redirect_url=" + encodeURIComponent("https://jobak.net/dashboard/applications?x=1#top")), "/dashboard/applications?x=1#top");
    assert.equal(from("?redirect_url=" + encodeURIComponent("/dashboard/matches")), "/dashboard/matches");
});

test("a redirect_url to another site is ignored", () => {
    assert.equal(from("?redirect_url=" + encodeURIComponent("https://evil.example/phish")), "/dashboard");
    assert.equal(from("?redirect_url=" + encodeURIComponent("//evil.example/phish")), "/dashboard");
    assert.equal(from("?redirect_url=javascript:alert(1)"), "/dashboard");
});

test("a redirect_url back to sign-in or sign-up is ignored, so the page can't loop", () => {
    assert.equal(from("?redirect_url=" + encodeURIComponent("https://jobak.net/login")), "/dashboard");
    assert.equal(from("?redirect_url=" + encodeURIComponent("/register/verify-email-address")), "/dashboard");
});

test("a path that would be read as another site (//host) is ignored", () => {
    assert.equal(from("?redirect_url=" + encodeURIComponent("https://jobak.net//evil.example/phish")), "/dashboard");
    assert.equal(from("?redirect_url=" + encodeURIComponent("/.//evil.example/phish")), "/dashboard");
    assert.equal(from("?redirect_url=" + encodeURIComponent("/\\evil.example/phish")), "/dashboard");
});
