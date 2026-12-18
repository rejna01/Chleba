const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  MAX_MESSAGES,
  MAX_TEXT,
  REACTIONS,
  readMessages,
  addOwn,
  react,
  markSeen,
  mergeMessages,
} = require("../adapter/messages");

const dm = (i, more) => ({ i, f: "dm", t: i, at: 1, ...more });
const pl = (i) => ({ i, f: "pl", t: i, at: 2 });

test("limits", () => {
  assert.equal(MAX_MESSAGES, 200);
  assert.equal(MAX_TEXT, 2000);
  assert.deepEqual(REACTIONS, ["u", "d", "q"]);
});

test("what the player did meanwhile stays", () => {
  const now = [dm("a", { r: "u", ra: 5, sn: true }), pl("p")];
  assert.deepEqual(mergeMessages(now, [dm("a")], [dm("a"), dm("b")]), [...now, dm("b")]);
});

test("only what the DM deleted is deleted", () =>
  assert.deepEqual(mergeMessages([dm("a"), dm("b"), pl("p")], [dm("a"), dm("b")], [dm("b")]), [dm("b"), pl("p")]));

test("messages dropped from a full list don't come back", () => {
  const all = Array.from({ length: 201 }, (_, n) => dm("m" + n));
  const merged = mergeMessages(all.slice(1), all.slice(0, 200), [...all.slice(1, 200), dm("new")]);
  assert.equal(merged.length, 200);
  assert.ok(!merged.some((m) => m.i === "m0") && merged.at(-1).i === "new");
});

test("merging leaves its inputs as they were", () => {
  const now = [dm("a")];
  const seen = [dm("a")];
  const sent = [dm("a"), dm("b")];
  mergeMessages(now, seen, sent);
  assert.deepEqual([now, seen, sent], [[dm("a")], [dm("a")], [dm("a"), dm("b")]]);
});

test("broken lists from the DM Screen are taken as empty", () => {
  assert.deepEqual(mergeMessages([pl("p")], null, "x"), [pl("p")]);
  assert.deepEqual(mergeMessages([pl("p")], [], [null, { t: "no id" }, dm("b")]), [pl("p"), dm("b")]);
});

test("the same message sent again is one", () => {
  const once = addOwn([], { i: "x1", t: "Ahoj" }, 10);
  assert.deepEqual(once, [{ i: "x1", f: "pl", t: "Ahoj", at: 10 }]);
  assert.equal(addOwn(once, { i: "x1", t: "Ahoj" }, 20), once);
});

test("a full list drops its oldest message", () => {
  const full = Array.from({ length: 200 }, (_, n) => dm("m" + n));
  const next = addOwn(full, { i: "x1", t: "Ahoj" }, 10);
  assert.equal(next.length, 200);
  assert.equal(next[0].i, "m1");
  assert.equal(next.at(-1).i, "x1");
});

test("a reaction belongs to a message from the DM", () => {
  assert.deepEqual(react([dm("a")], "a", "q", 7), [dm("a", { sn: true, r: "q", ra: 7 })]);
  assert.deepEqual(react([pl("p")], "p", "q", 7), [pl("p")]);
});

test("marking read touches only the DM's messages named", () => {
  const list = [dm("a"), dm("b"), pl("p")];
  assert.deepEqual(markSeen(list, ["a", "p"]), [dm("a", { sn: true }), dm("b"), pl("p")]);
  assert.deepEqual(list, [dm("a"), dm("b"), pl("p")]);
});

test("a broken list is an empty one", () => {
  for (const raw of [undefined, "", "{", "null", '{"a":1}']) assert.deepEqual(readMessages(raw), []);
  assert.deepEqual(readMessages('[null,{"i":"a","f":"dm","t":"a","at":1}]'), [dm("a")]);
});

test("messages without text or with an unknown sender are left out", () => {
  const raw = JSON.stringify([
    { i: "a", f: "pl", t: { a: 1 } },
    { i: "b", f: "pl" },
    { i: "c", f: "xx", t: "c", at: 1 },
    { i: "d", t: "d", at: 1 },
    dm("e"),
    { i: "s", f: "ses", t: "Session 1", at: 1 },
  ]);
  assert.deepEqual(readMessages(raw), [dm("e"), { i: "s", f: "ses", t: "Session 1", at: 1 }]);
  assert.deepEqual(mergeMessages([], [], [{ i: "x", f: "dm", t: 5 }, dm("y")]), [dm("y")]);
});
