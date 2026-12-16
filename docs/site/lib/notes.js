/*
 * Notes on the docs: highlights and comments, kept as a history of actions.
 *
 * Loaded two ways: by the portal with <script src> (it becomes window.JobakNotes;
 * a module script would not load from file://), and by Node with require() for
 * tests and the server's validation. So: a classic script, no imports.
 *
 * An action is one line of .visualizer-history/<doc>.jsonl:
 *   add    { note: { kind, color, quote, prefix, suffix, heading, comment } }
 *   edit   { target: <add id>, comment }
 *   remove { target: <add id> }
 *   undo   { target: <any action id but another undo> }
 * The notes on a doc are whatever replaying its actions leaves.
 */
(function (root) {
  "use strict";

  var COLORS = ["yellow", "green", "pink", "blue"];
  var KINDS = ["highlight", "comment"];
  var TYPES = ["add", "edit", "remove", "undo"];
  var CONTEXT = 32;
  var LIMITS = { quote: 2000, comment: 5000, context: 200, heading: 300, id: 100 };

  var isStr = function (v, max, min) {
    return typeof v === "string" && v.length <= max && v.length >= (min || 0);
  };

  /** True when `a` is an action this file knows how to replay. Anything else is skipped, never fatal. */
  function isValidAction(a) {
    if (!a || typeof a !== "object" || Array.isArray(a)) return false;
    if (!isStr(a.id, LIMITS.id, 1) || !isStr(a.at, 40, 1) || TYPES.indexOf(a.type) < 0) return false;
    if (a.type === "add") {
      var n = a.note;
      if (!n || typeof n !== "object") return false;
      if (KINDS.indexOf(n.kind) < 0 || COLORS.indexOf(n.color) < 0) return false;
      if (!isStr(n.quote, LIMITS.quote, 1) || !n.quote.trim()) return false;
      if (n.comment != null && !isStr(n.comment, LIMITS.comment)) return false;
      if (n.prefix != null && !isStr(n.prefix, LIMITS.context)) return false;
      if (n.suffix != null && !isStr(n.suffix, LIMITS.context)) return false;
      if (n.heading != null && !isStr(n.heading, LIMITS.heading)) return false;
      return true;
    }
    if (!isStr(a.target, LIMITS.id, 1)) return false;
    if (a.type === "edit") return isStr(a.comment, LIMITS.comment);
    return true;
  }

  function makeAction(type, fields) {
    var id = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
    var action = { id: id, at: new Date().toISOString(), type: type };
    for (var k in fields) if (Object.prototype.hasOwnProperty.call(fields, k)) action[k] = fields[k];
    return action;
  }

  function clip(s) {
    s = String(s).replace(/\s+/g, " ").trim();
    return s.length > 60 ? s.slice(0, 57) + "…" : s;
  }

  /**
   * Replays a doc's actions. Undo is applied as "this action never happened",
   * whatever its position, so undoing an edit brings back the comment before it
   * and undoing a remove brings the note back as it was.
   */
  function replay(actions) {
    var valid = (actions || []).filter(isValidAction);
    var byId = {};
    valid.forEach(function (a) { byId[a.id] = a; });

    var undone = {};
    valid.forEach(function (a) {
      if (a.type !== "undo") return;
      var target = byId[a.target];
      if (target && target.type !== "undo") undone[a.target] = a.id;
    });

    var notes = {};
    var order = [];
    valid.forEach(function (a) {
      if (a.type === "undo" || undone[a.id]) return;
      if (a.type === "add") {
        var n = a.note;
        notes[a.id] = {
          id: a.id, kind: n.kind, color: n.color, quote: n.quote,
          prefix: n.prefix || "", suffix: n.suffix || "", heading: n.heading || null,
          comment: n.comment || "", at: a.at, updatedAt: a.at, removed: false,
        };
        order.push(a.id);
      } else if (notes[a.target]) {
        if (a.type === "edit") { notes[a.target].comment = a.comment; notes[a.target].updatedAt = a.at; }
        if (a.type === "remove") notes[a.target].removed = true;
      }
    });

    function summary(a) {
      if (a.type === "add") return (a.note.kind === "comment" ? "Commented on “" : "Highlighted “") + clip(a.note.quote) + "”";
      var target = byId[a.target];
      var what = target && target.type === "add" ? " on “" + clip(target.note.quote) + "”" : "";
      if (a.type === "edit") return "Edited the comment" + what;
      if (a.type === "remove") return "Removed the note" + what;
      return "Undid: " + (target ? summary(target) : "an action that is no longer in the history");
    }

    return {
      notes: order.map(function (id) { return notes[id]; }).filter(function (n) { return !n.removed; }),
      log: valid.slice().reverse().map(function (a) {
        return { action: a, undone: Boolean(undone[a.id]), summary: summary(a) };
      }),
    };
  }

  /** What to remember about a selection so it can be found again after the doc changes. */
  function capture(text, start, end, heading) {
    return {
      quote: text.slice(start, end),
      prefix: text.slice(Math.max(0, start - CONTEXT), start),
      suffix: text.slice(end, end + CONTEXT),
      heading: heading || null,
    };
  }

  function sharedTail(a, b) {
    var n = 0;
    while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
    return n;
  }
  function sharedHead(a, b) {
    var n = 0;
    while (n < a.length && n < b.length && a[n] === b[n]) n++;
    return n;
  }

  /**
   * Where a note's quote is in `text` now: the exact quote, the occurrence whose
   * surrounding text matches best when there are several, then the quote with
   * any run of whitespace allowed to differ. Null when it is gone.
   */
  function locate(text, anchor) {
    if (!anchor || !anchor.quote) return null;
    var prefix = anchor.prefix || "";
    var suffix = anchor.suffix || "";

    function best(matches) {
      if (!matches.length) return null;
      var top = null, topScore = -1;
      matches.forEach(function (m) {
        var score =
          sharedTail(text.slice(Math.max(0, m.start - prefix.length), m.start), prefix) +
          sharedHead(text.slice(m.end, m.end + suffix.length), suffix);
        if (score > topScore) { top = m; topScore = score; }
      });
      return { start: top.start, end: top.end };
    }

    var exact = [];
    for (var i = text.indexOf(anchor.quote); i >= 0; i = text.indexOf(anchor.quote, i + 1))
      exact.push({ start: i, end: i + anchor.quote.length });
    if (exact.length) return best(exact);

    var words = anchor.quote.trim().split(/\s+/).map(function (w) {
      return w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    });
    if (!words.length || !words[0]) return null;
    var re = new RegExp(words.join("\\s+"), "g");
    var loose = [];
    var m;
    while ((m = re.exec(text))) loose.push({ start: m.index, end: m.index + m[0].length });
    return best(loose);
  }

  var api = {
    COLORS: COLORS, replay: replay, makeAction: makeAction, capture: capture, locate: locate, isValidAction: isValidAction,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.JobakNotes = api;
})(this);
