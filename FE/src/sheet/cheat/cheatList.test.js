import { test } from "node:test";
import assert from "node:assert/strict";
import { addOwn, hide, pin, readCheat, removeOwn, show, unpin } from "./cheatList.js";

const EMPTY = { pinned: [], hidden: [], own: [] };
const after = (raw, ...changes) => readCheat(changes.reduce((text, change) => change(text), raw));
const line = { id: "x1", kind: "bonus", name: "Bomb", note: "2d6" };

test("pinning and hiding exclude each other", () => {
  assert.deepEqual(after("", pin("a"), pin("b"), pin("a")), { ...EMPTY, pinned: ["a", "b"] });
  assert.deepEqual(after("", pin("a"), hide("a")), { ...EMPTY, hidden: ["a"] });
  assert.deepEqual(after("", hide("a"), pin("a")), { ...EMPTY, pinned: ["a"] });
  assert.deepEqual(after("", pin("a"), unpin("a"), hide("b"), show("b")), EMPTY);
});

test("own lines", () => {
  assert.deepEqual(after("", addOwn(line), addOwn(line)), { ...EMPTY, own: [line] });
  assert.deepEqual(after("", addOwn(line), pin("x1"), removeOwn("x1")), EMPTY);
  assert.deepEqual(after("", addOwn({ ...line, name: " " })), EMPTY);
  assert.deepEqual(after("", addOwn({ ...line, kind: "free" })), EMPTY);
});

test("what isn't understood is neither shown nor lost", () => {
  for (const raw of ["", "{", "[]", "5", undefined]) assert.deepEqual(readCheat(raw), EMPTY);
  const raw = JSON.stringify({ pinned: ["a", 5], own: [line, { id: "y" }], later: 1 });
  assert.deepEqual(readCheat(raw), { pinned: ["a"], hidden: [], own: [line] });
  assert.deepEqual(JSON.parse(hide("b")(raw)), { pinned: ["a", 5], hidden: ["b"], own: [line, { id: "y" }], later: 1 });
  assert.equal(unpin("z")(raw), raw);
});
