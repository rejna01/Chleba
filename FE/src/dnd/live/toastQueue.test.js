import { test } from "node:test";
import assert from "node:assert/strict";
import { addNotice, removeNotice, expiredIds } from "./toastQueue.js";

const hp = (id, from, to, createdAt, field = "currentHitPoints", label = "HP") => ({
  id,
  kind: "hp",
  field,
  label,
  from,
  to,
  text: `DM: ${label} ${from} → ${to}`,
  sticky: false,
  ref: null,
  createdAt,
});
const cond = (id, text, createdAt) => ({
  id,
  kind: "cond",
  field: null,
  label: null,
  from: null,
  to: null,
  text,
  sticky: true,
  ref: null,
  createdAt,
});

test("quick repeats of the same field merge into one toast", () => {
  let list = addNotice([], hp(1, "84", "83", 0));
  list = addNotice(list, hp(2, "83", "82", 1000));
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 1);
  assert.equal(list[0].from, "84");
  assert.equal(list[0].to, "82");
  assert.equal(list[0].text, "DM: HP 84 → 82");
  assert.equal(list[0].createdAt, 1000);
});

test("a change after the merge window starts a new toast", () => {
  let list = addNotice([], hp(1, "84", "83", 0));
  list = addNotice(list, hp(2, "83", "82", 1000));
  list = addNotice(list, hp(3, "82", "81", 3500));
  assert.equal(list.length, 2);
  assert.equal(list[1].text, "DM: HP 82 → 81");
});

test("different fields are not merged", () => {
  let list = addNotice([], hp(1, "84", "83", 0));
  list = addNotice(list, hp(2, "0", "5", 500, "temporaryHitPoints", "temp HP"));
  assert.equal(list.length, 2);
});

test("sticky notices are never merged", () => {
  let list = addNotice([], cond(1, "DM: you are Prone", 0));
  list = addNotice(list, cond(2, "DM: you are Poisoned", 100));
  assert.equal(list.length, 2);
});

test("a notice already in the list is ignored", () => {
  const list = addNotice([], cond(1, "DM: you are Prone", 0));
  assert.equal(addNotice(list, cond(1, "DM: you are Prone", 0)).length, 1);
});

test("removeNotice drops by id", () => {
  const list = addNotice(addNotice([], cond(1, "a", 0)), cond(2, "b", 0));
  assert.deepEqual(
    removeNotice(list, 1).map((n) => n.id),
    [2],
  );
});

test("expiredIds returns non-sticky toasts older than 5 s", () => {
  let list = addNotice([], hp(1, "84", "83", 1000));
  list = addNotice(list, cond(2, "DM: you are Prone", 0));
  list = addNotice(list, hp(3, "0", "5", 4000, "temporaryHitPoints", "temp HP"));
  assert.deepEqual(expiredIds(list, 6000), [1]);
});
