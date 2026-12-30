import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { replay, makeAction, capture, locate, isValidAction } = require("./notes.js");

const addHighlight = (quote, extra = {}) =>
  makeAction("add", { note: { kind: "comment", color: "yellow", quote, prefix: "", suffix: "", heading: null, comment: "first", ...extra } });

test("add → edit → remove leaves no notes; undoing the remove brings back the edited comment", () => {
  const add = addHighlight("Jobak is free");
  const edit = makeAction("edit", { target: add.id, comment: "second" });
  const remove = makeAction("remove", { target: add.id });
  assert.equal(replay([add, edit, remove]).notes.length, 0);

  const undo = makeAction("undo", { target: remove.id });
  const { notes } = replay([add, edit, remove, undo]);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].comment, "second");
});

test("undoing an edit restores the comment before it", () => {
  const add = addHighlight("Jobak is free");
  const edit = makeAction("edit", { target: add.id, comment: "second" });
  const undo = makeAction("undo", { target: edit.id });
  assert.equal(replay([add, edit, undo]).notes[0].comment, "first");
});

test("undoing an add hides the note, and the history lists every action newest first with what was undone", () => {
  const add = addHighlight("Jobak is free");
  const undo = makeAction("undo", { target: add.id });
  const { notes, log } = replay([add, undo]);
  assert.equal(notes.length, 0);
  assert.equal(log.length, 2);
  assert.equal(log[0].action.id, undo.id);
  assert.equal(log[1].undone, true);
});

test("an undo of an undo is ignored", () => {
  const add = addHighlight("Jobak is free");
  const undo = makeAction("undo", { target: add.id });
  const redo = makeAction("undo", { target: undo.id });
  assert.equal(replay([add, undo, redo]).notes.length, 0);
});

test("locate finds a quote that moved later in an edited doc", () => {
  const before = "Intro. Jobak is free and stays free. End.";
  const anchor = capture(before, 7, 7 + "Jobak is free".length);
  const after = "x".repeat(200) + before;
  assert.deepEqual(locate(after, anchor), { start: 207, end: 207 + "Jobak is free".length });
});

test("locate picks the occurrence whose surrounding text matches", () => {
  const text = "Cost: about $0.03 per run. Limit: about $0.03 per page.";
  const second = text.lastIndexOf("about $0.03");
  const anchor = capture(text, second, second + "about $0.03".length);
  assert.equal(locate(text, anchor).start, second);
});

test("locate returns null when the quote is gone", () => {
  const anchor = capture("Jobak is free.", 0, 5);
  assert.equal(locate("Something else entirely.", anchor), null);
});

test("locate tolerates changed whitespace inside the quote", () => {
  const anchor = { quote: "is   free", prefix: "Jobak ", suffix: "" };
  assert.deepEqual(locate("Jobak is free.", anchor), { start: 6, end: 13 });
});

test("replay skips an action that fails isValidAction and replays the rest", () => {
  const good = addHighlight("Jobak is free");
  const bad = { id: "x", at: "2026", type: "add", note: { kind: "highlight", color: "purple", quote: "a" } };
  assert.equal(isValidAction(bad), false);
  assert.equal(replay([bad, good]).notes.length, 1);
});

test("isValidAction rejects an empty or oversized quote and an oversized comment", () => {
  assert.equal(isValidAction(addHighlight("")), false);
  assert.equal(isValidAction(addHighlight("a".repeat(2001))), false);
  assert.equal(isValidAction(addHighlight("ok", { comment: "c".repeat(5001) })), false);
  assert.equal(isValidAction(addHighlight("ok")), true);
});
