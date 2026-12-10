import assert from "node:assert/strict";
import { test } from "node:test";

import { blockedStorage, memoryStorage } from "../../interview-prep/lib/test-storage";
import { readSteelKey, removeSteelKey, saveSteelKey, steelKeyName } from "./steel-key-store";

test("keys by account", () => {
  const storage = memoryStorage();
  assert.equal(saveSteelKey("a", "ste-one", storage), true);

  assert.deepEqual(readSteelKey("a", storage), { state: "saved", key: "ste-one" });
  assert.deepEqual(readSteelKey("b", storage), { state: "none" });
  assert.equal(storage.getItem("jobak.steel-key.a"), "ste-one");
  assert.equal(steelKeyName("a"), "jobak.steel-key.a");
});

test("blocked storage reads blocked", () => {
  const storage = blockedStorage();
  assert.deepEqual(readSteelKey("a", storage), { state: "blocked" });
  assert.equal(saveSteelKey("a", "ste-one", storage), false);
  assert.doesNotThrow(() => removeSteelKey("a", storage));
  assert.deepEqual(readSteelKey("a", undefined), { state: "blocked" });
});

test("remove forgets the key", () => {
  const storage = memoryStorage();
  saveSteelKey("a", "ste-one", storage);
  saveSteelKey("b", "ste-two", storage);
  removeSteelKey("a", storage);

  assert.deepEqual(readSteelKey("a", storage), { state: "none" });
  assert.deepEqual(readSteelKey("b", storage), { state: "saved", key: "ste-two" });
});

test("a blank saved value reads as none", () => {
  const storage = memoryStorage();
  storage.setItem("jobak.steel-key.a", "   ");
  assert.deepEqual(readSteelKey("a", storage), { state: "none" });
});
