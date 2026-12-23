import assert from "node:assert/strict";
import { test } from "node:test";

import { blockedStorage, memoryStorage } from "../../interview-prep/lib/test-storage";
import { readSteelKey, removeSteelKey, saveSteelKey, STEEL_KEY_CHANGED, steelKeyName } from "@/frontend/modules/ai-tools/shared/lib/steel-key-store";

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

function recordingTarget() {
  const types: string[] = [];
  return { types, target: { dispatchEvent: (event: Event) => (types.push(event.type), true) } };
}

test("saving and removing announce the change", () => {
  const storage = memoryStorage();
  const { types, target } = recordingTarget();

  assert.equal(saveSteelKey("a", "ste-one", storage, target), true);
  removeSteelKey("a", storage, target);

  assert.deepEqual(types, [STEEL_KEY_CHANGED, STEEL_KEY_CHANGED]);
  assert.equal(STEEL_KEY_CHANGED, "jobak:steel-key");
});

test("a save that fails announces nothing", () => {
  const { types, target } = recordingTarget();
  assert.equal(saveSteelKey("a", "ste-one", blockedStorage(), target), false);
  assert.equal(saveSteelKey("a", "ste-one", undefined, target), false);
  assert.deepEqual(types, []);
});

test("a blank key is not saved", () => {
  const storage = memoryStorage();
  const { types, target } = recordingTarget();

  assert.equal(saveSteelKey("a", "   ", storage, target), false);
  assert.equal(saveSteelKey("a", "", storage, target), false);
  assert.deepEqual(readSteelKey("a", storage), { state: "none" });
  assert.deepEqual(types, []);
});

test("saving trims the key", () => {
  const storage = memoryStorage();
  saveSteelKey("a", "  ste-one \n", storage, undefined);
  assert.equal(storage.getItem("jobak.steel-key.a"), "ste-one");
});
