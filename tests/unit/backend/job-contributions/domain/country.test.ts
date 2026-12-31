import assert from "node:assert/strict";
import { test } from "node:test";

import { countryFromLocation } from "@/backend/modules/job-contributions/domain/country";

test("a location naming the country gets it", () => {
    assert.equal(countryFromLocation("Cairo, Egypt", "EG"), "EG");
    assert.equal(countryFromLocation("egypt", "EG"), "EG");
});

test("a location naming one of its main cities gets it", () => {
    assert.equal(countryFromLocation("New Cairo", "EG"), "EG");
    assert.equal(countryFromLocation("Riyadh", "SA"), "SA");
    assert.equal(countryFromLocation("Dubai - UAE", "AE"), "AE");
});

test("the Arabic name counts", () => {
    assert.equal(countryFromLocation("القاهرة، مصر", "EG"), "EG");
});

test("a location elsewhere gets none", () => {
    assert.equal(countryFromLocation("San Francisco, CA", "EG"), null);
    assert.equal(countryFromLocation("Remote", "EG"), null);
});

test("no location gets none", () => {
    assert.equal(countryFromLocation(null, "EG"), null);
    assert.equal(countryFromLocation("", "EG"), null);
});

test("a city name inside another word doesn't count", () => {
    assert.equal(countryFromLocation("Suezmax Shipping, Oslo", "EG"), null);
});
