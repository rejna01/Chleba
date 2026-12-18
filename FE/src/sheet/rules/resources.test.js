import { test } from "node:test";
import assert from "node:assert/strict";
import { readCounters, readUsed, resourcesOf } from "./resources.js";

const levels = (f) => Array.from({ length: 20 }, (_, i) => f(i + 1));
const feature = (name, level, ...uses) => ({ name, level, source: "X", entries: [], uses });
const RANGER = {
  name: "Ranger",
  source: "X",
  resources: [{ name: "Marks", max: { levels: levels((l) => (l < 2 ? 0 : l)) }, rest: "long" }],
  features: [
    feature("Tireless", 10, { name: "Tireless", max: { ability: "wis", min: 1 }, rest: "long", text: true }),
    feature("Luck", 1, { name: "Luck", max: { n: 1 }, rest: "short" }),
    feature("Better Luck", 5, { name: "Luck", max: { n: 2 }, rest: "short", later: { 10: "long" } }),
    { name: "Plain", level: 1, entries: [] },
  ],
  subclass: { name: "Scout", features: [feature("Luck", 3, { name: "Luck", max: { prof: 2 }, rest: "long", text: true })] },
};
const pick = (level) => [{ name: "Ranger", source: "X", sub: "Scout", subSource: "X", level }];
const at = (level, more = {}) => resourcesOf({ picks: pick(level), details: [RANGER], feats: [], index: null, values: { wisdom: "16" }, pact: null, ...more });
const brief = (list) => list.map((r) => [r.id, r.max, r.rest]);

test("resources of a class and its subclass at a level", () => {
  assert.deepEqual(brief(at(1)), [["Ranger:Luck", 1, "short"]]);
  assert.deepEqual(brief(at(5)), [
    ["Ranger:Marks", 5, "long"],
    ["Ranger:Luck", 2, "short"],
    ["Ranger:Luck (Scout)", 6, "long"],
  ]);
  assert.deepEqual(brief(at(10)), [
    ["Ranger:Marks", 10, "long"],
    ["Ranger:Luck", 2, "long"],
    ["Ranger:Tireless", 3, "long"],
    ["Ranger:Luck (Scout)", 8, "long"],
  ]);
  const [, luck, tireless, scout] = at(10);
  assert.deepEqual([luck.from, luck.text, scout.from, tireless.text], ["Ranger", false, "Scout", true]);
});

test("every way an amount is given", () => {
  const maxOf = (max, level, values = {}) => {
    const cls = { name: "A", features: [feature("F", 1, { name: "F", max, rest: "long" })] };
    const [r] = resourcesOf({ picks: [{ name: "A", level }], details: [cls], feats: [], index: null, values });
    return r?.missing || r?.max;
  };
  const on = (max, values) => [1, 5, 20].map((l) => maxOf(max, l, values));
  assert.deepEqual(on({ n: 3 }), [3, 3, 3]);
  assert.deepEqual(on({ levels: levels((l) => (l === 20 ? -1 : l)) }), [1, 5, Infinity]);
  assert.deepEqual(on({ prof: 1 }), [2, 3, 6]);
  assert.deepEqual(on({ perLevel: 5 }), [5, 25, 100]);
  assert.deepEqual(on({ perLevel: 1, plus: 1 }), [2, 6, 21]);
  const charisma = (text) => ({ charisma: text });
  assert.equal(maxOf({ ability: "cha", plus: 1 }, 1, charisma("18")), 5);
  assert.equal(maxOf({ ability: "cha", min: 1 }, 1, charisma("8 (-1)")), 1);
  assert.equal(maxOf({ ability: "cha" }, 1, charisma("8")), undefined); // nothing to count
  for (const unclear of ["", undefined, "+5", "3 (16)"]) assert.equal(maxOf({ ability: "cha", min: 1 }, 1, charisma(unclear)), "Charisma");
});

test("more classes: the proficiency bonus comes from all levels, the rest from each one's own", () => {
  const cls = (name, max) => ({ name, features: [feature("F", 1, { name: "F", max, rest: "long" })] });
  const picks = [{ name: "A", level: 4 }, { name: "B", level: 1 }];
  const list = resourcesOf({ picks, details: [cls("A", { prof: 1 }), cls("B", { perLevel: 5 })], feats: [], index: null, values: {} });
  assert.deepEqual(brief(list), [["A:F", 3, "long"], ["B:F", 5, "long"]]);
});

test("features from other books count only when the book is ticked", () => {
  const cls = { name: "A", source: "X", features: [{ ...feature("F", 1, { name: "F", max: { n: 1 }, rest: "long" }), source: "Y", extra: true }] };
  const index = { books: [{ code: "X" }, { code: "Y" }], feats: [], classes: [] };
  const list = (books) => resourcesOf({ picks: [{ name: "A", level: 1 }], details: [cls], feats: [], index, values: { _books: JSON.stringify(books) } });
  assert.equal(list(["X"]).length, 0);
  assert.equal(list(["X", "Y"]).length, 1);
});

test("pact slots beside another casting class", () => {
  const [r] = at(1, { pact: { count: 2, level: 3 } }).slice(-1);
  assert.deepEqual([r.id, r.max, r.rest, r.from, r.name], ["pact", 2, "short", "Warlock", "Pact Magic (Level 3)"]);
});

const index = { books: [], classes: [], feats: [{ name: "Lucky", source: "X", uses: [{ name: "Luck Points", max: { prof: 1 }, rest: "long", text: true }] }, { name: "Plain", source: "X" }] };
const lucky = { id: "f1", name: "Lucky", source: "X" };

test("feats from the list, also without a picked class", () => {
  const of = (values, feats = [lucky]) => resourcesOf({ picks: [], details: [], feats, index, values });
  assert.deepEqual(brief(of({ classAndLevel: "Homebrew 9" })), [["feat:f1:Luck Points", 4, "long"]]);
  assert.equal(of({ classAndLevel: "Homebrew", level: "5" })[0].max, 3);
  assert.equal(of({})[0].missing, "Level");
  assert.equal(of({})[0].from, "Lucky");
  assert.deepEqual(of({ level: "5" }, [{ id: "o", name: "Lucky" }, { id: "p", name: "Plain", source: "X" }]), []);
});

const used = (o) => ({ wisdom: "16", _used: JSON.stringify(o) });

test("used amounts: never above the maximum, kept while the class is another one", () => {
  const marks = (level, n) => at(level, { values: used({ "Ranger:Marks": n }) })[0].used;
  assert.deepEqual([marks(10, 6), marks(4, 6), marks(10, 0)], [6, 4, 0]);
  const values = used({ "Ranger:Marks": 3 });
  assert.deepEqual(resourcesOf({ picks: [], details: [], feats: [], index: null, values }), []);
  assert.equal(at(5, { values })[0].used, 3);
});

test("the player's corrections and own counters", () => {
  const counters = [
    { id: "x", of: "Ranger:Marks", max: 7, rest: "short" },
    { id: "y", of: "Ranger:Luck", hidden: true },
    { id: "z", of: "Ranger:Tireless", max: 5 },
    { id: "gone", of: "Druid:Shape", max: 5 },
    { id: "c1", name: "Wand", max: 12, rest: "none" },
  ];
  const list = at(10, { values: { _counters: JSON.stringify(counters), _used: '{"c1":4}' } });
  const by = Object.fromEntries(list.map((r) => [r.id, r]));
  assert.deepEqual([by["Ranger:Marks"].max, by["Ranger:Marks"].rest], [7, "short"]);
  assert.deepEqual(by["Ranger:Marks"].rules, { max: 10, rest: "long" });
  assert.equal(by["Ranger:Luck"].hidden, true);
  assert.deepEqual([by["Ranger:Tireless"].max, by["Ranger:Tireless"].missing, by["Ranger:Tireless"].text], [5, undefined, false]);
  assert.deepEqual([by.c1.name, by.c1.max, by.c1.rest, by.c1.used, by.c1.own], ["Wand", 12, "none", 4, true]);
  assert.equal(list.length, 5);
});

test("damaged or old data", () => {
  for (const raw of [undefined, "", "{", "null", "3", '"x"']) {
    assert.deepEqual(readCounters(raw), [], raw);
    assert.deepEqual(readUsed(raw), {}, raw);
  }
  assert.deepEqual(readUsed('{"a":2,"b":"3","c":-1,"d":1.5,"e":0}'), { a: 2 });
  assert.deepEqual(readUsed("[1,2]"), {});
  const odd = [null, 5, { id: "a" }, { id: "b", name: "B", max: 0, rest: "long" }, { id: "c", name: "C", max: 2, rest: "later" }, { id: "d", of: "X", max: "3", rest: 5 }, { id: "e", name: "E", max: 1000, rest: "long" }];
  assert.deepEqual(readCounters(JSON.stringify(odd)), [{ id: "c", name: "C", max: 2, rest: "none" }, { id: "d", of: "X" }]);
  const old = { name: "Ranger", features: [{ name: "Tireless", level: 1, entries: [] }], subclass: null };
  assert.deepEqual(resourcesOf({ picks: pick(5).concat(pick(1)), details: [old, "unknown"], feats: [lucky], index: { books: [], classes: [] }, values: {} }), []);
});

test("a counter of free casts keeps its spell", () => {
  const raw = JSON.stringify([{ id: "a", name: "Glow", max: 1, rest: "long", spell: "Glow" }, { id: "b", name: "Dusk", max: 1, rest: "long", spell: 5 }]);
  assert.deepEqual(readCounters(raw).map((c) => c.spell), ["Glow", undefined]);
  const [own] = resourcesOf({ picks: [], details: [], feats: [], index: null, values: { _counters: raw, _used: '{"a":1}' }, pact: null });
  assert.deepEqual([own.spell, own.used, own.rest], ["Glow", 1, "long"]);
});
