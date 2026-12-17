import { test } from "node:test";
import assert from "node:assert/strict";
import { addCompanion, changedParts, damage, editCompanion, heal, hpNow, readCompanions, removeCompanion, restCompanion, setHp, setTempHp } from "./companionList.js";

const raw = (more = {}) => JSON.stringify([{ id: "a", name: "Drake", source: "FTD", ...more }]);
const first = (text) => JSON.parse(text)[0];

test("damage takes temporary HP first and never goes under 0", () => {
  assert.equal(first(damage("a", 5, 55)(raw())).hp, 50);
  const hit = first(damage("a", 5, 55)(raw({ tempHp: 3 })));
  assert.deepEqual([hit.hp, "tempHp" in hit], [53, false]);
  const soft = first(damage("a", 2, 55)(raw({ tempHp: 3 })));
  assert.deepEqual([soft.tempHp, "hp" in soft], [1, false]);
  assert.equal(first(damage("a", 99, 55)(raw({ hp: 4 }))).hp, 0);
});

test("healing stops at the maximum, and full HP isn't stored", () => {
  assert.equal(first(heal("a", 3, 55)(raw({ hp: 50 }))).hp, 53);
  assert.equal("hp" in first(heal("a", 30, 55)(raw({ hp: 50 }))), false);
  assert.equal("hp" in first(setHp("a", 60, 55)(raw({ hp: 50 }))), false);
  assert.equal(first(setHp("a", 7, 55)(raw())).hp, 7);
});

test("an unknown maximum limits nothing and full HP isn't assumed", () => {
  assert.equal(first(heal("a", 30, null)(raw({ hp: 50 }))).hp, 80);
  assert.equal(first(setHp("a", 60, null)(raw())).hp, 60);
  for (const change of [damage("a", 5, null), heal("a", 5, null)]) assert.equal("hp" in first(change(raw())), false);
});

test("the HP shown when the maximum changes", () => {
  assert.deepEqual([hpNow({}, 60), hpNow({ hp: 50 }, 60), hpNow({ hp: 60 }, 55), hpNow({ hp: 5 }, null), hpNow({}, null)], [60, 50, 55, 5, null]);
  // damage counts from what is shown
  assert.equal(first(damage("a", 5, 55)(raw({ hp: 60 }))).hp, 50);
});

test("changes from two devices both stay", () => {
  const other = damage("a", 10, 55)(raw());
  assert.equal(first(damage("a", 5, 55)(other)).hp, 40);
  const added = addCompanion({ id: "b", name: "Owl" })(other);
  assert.deepEqual(JSON.parse(added).map((c) => c.hp), [45, undefined]);
  assert.equal(addCompanion({ id: "b", name: "Owl" })(added), added);
  assert.equal(damage("gone", 5, 55)(added), added);
  assert.equal(editCompanion("gone", { label: "x" })(added), added);
  assert.deepEqual(JSON.parse(removeCompanion("a")(added)).map((c) => c.id), ["b"]);
  assert.equal(removeCompanion("gone")(added), added);
});

test("editing keeps the rest, also what this version doesn't know", () => {
  const before = raw({ hp: 5, later: { x: 1 }, typed: { ac: 19 }, choice: "Fire" });
  assert.deepEqual(first(editCompanion("a", { label: "Ohen", typed: { hp: 45 } })(before)), {
    id: "a", name: "Drake", source: "FTD", hp: 5, later: { x: 1 }, typed: { ac: 19, hp: 45 }, choice: "Fire", label: "Ohen",
  });
  const emptied = first(editCompanion("a", { choice: "", typed: { ac: null } })(before));
  assert.deepEqual(["typed" in emptied, "choice" in emptied], [false, false]);
  assert.equal(first(setTempHp("a", 7)(before)).tempHp, 7);
  assert.equal("tempHp" in first(setTempHp("a", 0)(raw({ tempHp: 4 }))), false);
});

test("an edit keeps what another device changed meanwhile in the same companion", () => {
  const own = raw({ source: undefined, own: { ac: "13", hp: "20", scores: { str: "14" } } });
  const other = editCompanion("a", { own: { text: "Long text", scores: { dex: "9" } } })(own);
  const mine = first(editCompanion("a", { own: { hp: "30", ac: "" } })(other));
  assert.deepEqual(mine.own, { hp: "30", text: "Long text", scores: { str: "14", dex: "9" } });
  assert.deepEqual(first(editCompanion("a", { own: { hp: "", text: "", scores: { str: "", dex: "" } } })(JSON.stringify([mine]))).own, { scores: {} });
});

test("changedParts", () => {
  assert.deepEqual(changedParts({ ac: "13", hp: "20", text: "a" }, { ac: "13", hp: "21", speed: "30" }), { hp: "21", text: "", speed: "30" });
});

test("one hit counts once, even when it is sent again after a lost answer", () => {
  const hit = damage("a", 5, 55);
  assert.equal(first(hit(hit(raw({ hp: 30 })))).hp, 25);
  assert.equal(first(damage("a", 5, 55)(hit(raw({ hp: 30 })))).hp, 20);
  const aid = heal("a", 5, 55);
  let text = aid(raw({ hp: 10 }));
  for (let i = 0; i < 20; i++) text = damage("a", 1, 55)(text);
  assert.ok(first(text).done.length <= 10);
  assert.equal("done" in readCompanions(text)[0], false);
});

test("what can't be read counts as none and stays until a change", () => {
  for (const bad of ["{oops", "5", "", undefined, '{"a":1}']) {
    assert.deepEqual(readCompanions(bad), []);
    assert.equal(removeCompanion("a")(bad), bad ?? "");
    assert.equal(JSON.parse(addCompanion({ id: "a", name: "Owl" })(bad)).length, 1);
  }
  const odd = JSON.stringify([null, 5, { id: "x" }, { id: "a", name: "Owl", hp: "many", tempHp: -3, typed: [1], spellLevel: 99, own: { ac: 5, hp: "7", scores: { str: 9, dex: "8" } } }, { id: "a", name: "Twin" }]);
  assert.deepEqual(readCompanions(odd), [{ id: "a", name: "Owl", own: { hp: "7", scores: { dex: "8" } } }]);
});

test("a rested companion is at full HP, the rest of it stays", () => {
  const more = { label: "Rex", typed: { hp: 9 }, done: ["x"], odd: 1 };
  const text = raw({ hp: 3, tempHp: 2, ...more });
  assert.deepEqual(first(restCompanion("a")(text)), first(raw(more)));
  assert.equal(restCompanion("b")(text), text);
});
