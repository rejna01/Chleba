import { test } from "node:test";
import assert from "node:assert/strict";
import { featureLevels, needsSubclass, readChoices, withNotes } from "./features.js";

const f = (name, level, more = {}) => ({ name, level, source: "PHB", entries: [name], ...more });
const detail = {
  name: "Ranger", source: "PHB", subclassLevel: 3,
  features: [f("Tracking", 1), f("Foe", 1, { source: "TCE", extra: true, optional: true }), f("Style", 2, { choose: true }), f("Attack", 5), f("Vanish", 14)],
  subclass: { name: "Drakewarden", source: "FTD", features: [f("Gift", 3, { source: "FTD" }), f("Wings", 7, { source: "FTD" })] },
};
const pick = (level) => ({ name: "Ranger", source: "PHB", sub: "Drakewarden", subSource: "FTD", level });
const shown = (level, ticked = new Set(["TCE"])) =>
  featureLevels(detail, pick(level), ticked).filter((l) => !l.ahead).flatMap((l) => l.items.map((i) => i.name));

test("features up to the level, the rest is ahead", () => {
  assert.deepEqual(shown(7), ["Tracking", "Foe", "Style", "Gift", "Attack", "Wings"]);
  const levels = featureLevels(detail, pick(7), new Set());
  assert.deepEqual(levels.map((l) => [l.level, l.ahead]), [[1, false], [2, false], [3, false], [5, false], [7, false], [14, true]]);
});

test("class features come before subclass ones on the same level", () => {
  const both = { ...detail, features: [...detail.features, f("Awareness", 3)] };
  const third = featureLevels(both, pick(3), new Set()).find((l) => l.level === 3);
  assert.deepEqual(third.items.map((i) => i.name), ["Awareness", "Gift"]);
});

test("an extra from another book shows only if that book is ticked", () => {
  assert.ok(!shown(1, new Set(["PHB"])).includes("Foe"));
  assert.ok(shown(1, null).includes("Foe")); // the book list isn't loaded
  const [tracking, foe] = featureLevels(detail, pick(1), new Set(["TCE"]))[0].items;
  assert.deepEqual([foe.book, foe.optional, foe.choose], ["TCE", true, false]);
  assert.equal(tracking.book, null);
  // the picked subclass stays whole, whatever is ticked
  assert.ok(shown(7, new Set()).includes("Gift"));
});

test("ids are the keys of the notes", () => {
  const items = featureLevels(detail, pick(7), null).flatMap((l) => l.items);
  assert.equal(items.find((i) => i.name === "Style").id, "Ranger:2:Style");
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
});

test("needsSubclass from the level that gives one", () => {
  const none = { ...detail, subclass: null };
  assert.deepEqual([2, 3, 10].map((l) => needsSubclass(none, pick(l))), [false, true, true]);
  assert.equal(needsSubclass(detail, pick(10)), false);
  assert.equal(needsSubclass({ ...none, subclassLevel: null }, pick(10)), false);
});

test("notes stay when the level changes", () => {
  let raw = "";
  raw = withNotes(raw, { "Ranger:7:Wings (Drakewarden)": "red" });
  raw = withNotes(raw, { "Ranger:2:Style": "Archery" });
  assert.ok(!shown(3).includes("Wings"));
  assert.deepEqual(readChoices({ _choices: raw }), { "Ranger:7:Wings (Drakewarden)": "red", "Ranger:2:Style": "Archery" });
  assert.equal(withNotes(raw, { "Ranger:2:Style": "  " }), '{"Ranger:7:Wings (Drakewarden)":"red"}');
  assert.equal(withNotes(raw, {}), raw);
});

test("damaged notes are no notes", () => {
  for (const raw of ["{oops", "[]", "5", "null", "", undefined]) assert.deepEqual(readChoices({ _choices: raw }), {}, raw);
  assert.deepEqual(readChoices({ _choices: '{"a":"x","b":5,"c":{"d":1}}' }), { a: "x" });
  assert.equal(withNotes("{oops", { a: "x" }), '{"a":"x"}');
});

test("subclass features have the subclass in their id", () => {
  const twice = { ...detail, features: [...detail.features, f("Gift", 3)] };
  const ids = featureLevels(twice, pick(3), null).find((l) => l.level === 3).items.map((i) => i.id);
  assert.deepEqual(ids, ["Ranger:3:Gift", "Ranger:3:Gift (Drakewarden)"]);
});

test("higher scores and an Epic Boon are choices", () => {
  const detail = { name: "A", features: ["Ability Score Improvement", "Epic Boon", "Other"].map((name) => ({ name, level: 4, entries: [] })), subclass: null };
  const [{ items }] = featureLevels(detail, { level: 4 }, null);
  assert.deepEqual(items.map((i) => [i.choose, Boolean(i.increase)]), [[true, true], [true, true], [false, false]]);
});
