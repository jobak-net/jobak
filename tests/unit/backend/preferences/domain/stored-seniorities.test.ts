import assert from "node:assert/strict";
import { test } from "node:test";

import { legacySeniority, storedSeniorities } from "@/backend/modules/preferences/domain/job-preferences";

/*
 * Staging and production share one database, and production runs the code
 * from before `seniorities` until main is merged: that code reads and writes
 * only the old single `seniority` column.
 */
test("the list is read as stored when the old column agrees with it", () => {
  assert.deepEqual(storedSeniorities("entry", ["entry", "mid"]), ["entry", "mid"]);
  assert.deepEqual(storedSeniorities(null, []), []);
});

test("a level the old code wrote since wins, alone", () => {
  assert.deepEqual(storedSeniorities("senior", ["entry", "mid"]), ["senior"]);
  assert.deepEqual(storedSeniorities("lead", []), ["lead"]);
});

test("the old code clearing the level clears the list", () => {
  assert.deepEqual(storedSeniorities(null, ["entry", "mid"]), []);
});

test("an unknown stored value is ignored", () => {
  assert.deepEqual(storedSeniorities("principal", ["mid"]), []);
  assert.deepEqual(storedSeniorities("mid", ["mid", "principal"]), ["mid"]);
});

test("the old column gets the first level of the list, or null", () => {
  assert.equal(legacySeniority(["entry", "mid"]), "entry");
  assert.equal(legacySeniority([]), null);
});
