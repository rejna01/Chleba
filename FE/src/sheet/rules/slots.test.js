import { test } from "node:test";
import assert from "node:assert/strict";
import { pactFieldLevel, offer, slotTotals } from "./slots.js";

// made-up tables: the level itself in the first column tells which row was used
const table = (extra = []) => Array.from({ length: 20 }, (_, i) => [i + 1, ...extra]);
const full = { name: "Mage", caster: "full", slots: table([1]) };
const half = { name: "Knight", caster: "1/2", slots: table([0]) };
const halfUp = { name: "Knight", caster: "artificer", slots: table([0]) };
const fighter = { name: "Fighter", subclass: { name: "Spellsword", caster: "1/3", slots: table([0]) } };
const plain = { name: "Thug", subclass: null };
const pact = { name: "Warlock", pact: Array.from({ length: 20 }, (_, i) => [i < 1 ? 1 : 2, Math.min(5, Math.ceil((i + 1) / 2))]) };
const totals = (...pairs) => slotTotals(pairs.map(([, level]) => ({ level })), pairs.map(([d]) => d));

test("one casting class has its own table", () => {
  assert.deepEqual(totals([full, 5]), { slots: { 1: 5, 2: 1 }, pact: null });
  assert.deepEqual(totals([half, 10], [plain, 3]), { slots: { 1: 10 }, pact: null });
  assert.deepEqual(totals([fighter, 7]).slots, { 1: 7 });
  assert.deepEqual(totals([plain, 7]), { slots: {}, pact: null });
});

test("several casting classes share the combined table, rounded by their edition", () => {
  assert.deepEqual(totals([half, 5], [full, 3]).slots, { 1: 4, 2: 3, 3: 2 }); // 2 + 3 = 5
  assert.deepEqual(totals([halfUp, 5], [full, 3]).slots, { 1: 4, 2: 3, 3: 3 }); // 3 + 3 = 6
  assert.deepEqual(totals([fighter, 7], [full, 1]).slots, { 1: 4, 2: 2 }); // 2 + 1 = 3
  assert.deepEqual(totals([half, 1], [fighter, 2]).slots, {});
});

test("pact slots: alone in their level, beside another casting class a resource", () => {
  assert.deepEqual(totals([pact, 5]), { slots: { 1: 0, 2: 0, 3: 2 }, pact: null });
  assert.deepEqual(totals([pact, 5], [plain, 1]), { slots: { 1: 0, 2: 0, 3: 2 }, pact: null });
  assert.deepEqual(totals([half, 3], [pact, 4]), { slots: { 1: 3, 2: 0 }, pact: { count: 2, level: 2 } });
});

test("classes that aren't loaded or were prepared before slots were known", () => {
  assert.deepEqual(slotTotals([{ level: 3 }, { level: 2 }], ["unknown", undefined]), { slots: {}, pact: null });
  assert.deepEqual(totals([{ name: "Wizard", features: [] }, 3]), { slots: {}, pact: null });
});

test("a different number is offered, players' own ways of writing the same one aren't", () => {
  for (const [stored, calculated, offered] of [
    ["", 4, null],
    [undefined, 4, null],
    [" \n", 4, null],
    ["4", 4, null],
    ["4/4\n", 4, null],
    ["3/4", 4, null],
    ["/4", 4, null],
    ["3", 4, 4],
    ["3/3", 4, 4],
    ["/SUROVINY", 4, 4],
    ["2/SR", 2, null],
    ["2", 0, 0],
    ["0", 0, null],
    ["2/SR", 0, null],
    ["", 0, null],
    ["1", undefined, null],
  ])
    assert.equal(offer(stored, calculated), offered, JSON.stringify([stored, calculated]));
});

test("a class that has no slots yet doesn't make it several casting classes", () => {
  const late = { name: "Squire", caster: "1/2", slots: Array.from({ length: 20 }, (_, i) => (i < 1 ? [0, 0] : [9, 9])) };
  assert.deepEqual(totals([late, 1], [half, 5]).slots, { 1: 5 });
  assert.deepEqual(totals([late, 1]).slots, {});
});

test("pact slots move to a higher level: the ones stored before are offered to go", () => {
  assert.deepEqual(totals([pact, 3]).slots, { 1: 0, 2: 2 });
  assert.deepEqual(totals([pact, 5]).slots, { 1: 0, 2: 0, 3: 2 });
  assert.deepEqual(totals([half, 3], [pact, 4]).slots, { 1: 3, 2: 0 });
});

test("which slot fields hold pact slots", () => {
  const level = (...classes) => pactFieldLevel(classes.map(([, n]) => ({ level: n })), classes.map(([c]) => c));
  const fighter = { name: "Fighter" };
  assert.deepEqual([level([pact, 3]), level([fighter, 2], [pact, 3])], [2, 2]);
  assert.deepEqual([level([half, 3], [pact, 4]), level([half, 3]), level(["failed", 3]), level()], [null, null, null, null]);
});
