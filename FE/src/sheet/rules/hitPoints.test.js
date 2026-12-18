import { test } from "node:test";
import assert from "node:assert/strict";
import { hpExtras, hpGain } from "./hitPoints.js";

const gain = (more) => hpGain({ die: 10, roll: null, conScore: 14, oldConScore: 14, level: 4, extras: [], ...more });

test("average or a roll, Con, at least 1", () => {
  assert.deepEqual(gain(), { gain: 8, conGain: 0, parts: "6 + 2 Con" });
  assert.equal(gain({ roll: 3 }).gain, 5);
  assert.deepEqual(gain({ die: 6, roll: 1, conScore: 1, oldConScore: 1 }), { gain: 1, conGain: 0, parts: "1 − 5 Con, nejméně 1" });
  assert.equal(gain({ conScore: 10, oldConScore: 10 }).parts, "6");
});

test("what is missing gives nothing, a roll is enough without a known die", () => {
  assert.equal(gain({ conScore: null }), null);
  assert.equal(gain({ die: null }), null);
  assert.equal(gain({ die: null, roll: 7 }).gain, 9);
});

test("a higher Con counts for the levels before, once", () => {
  const g = gain({ die: 8, conScore: 14, oldConScore: 13, level: 7, extras: [{ name: "Tough", total: 2 }] });
  assert.deepEqual(g, { gain: 9, conGain: 7, parts: "5 + 2 Con + 2 Tough + 7 za vyšší Con" });
  assert.equal(gain({ conScore: 15 }).conGain, 0);
});

const extras = (more) =>
  Object.fromEntries(hpExtras({ values: {}, feats: [], index: null, picks: [], details: [], level: 4, ...more }).map((e) => [e.name, e.total]));

test("Tough, dwarves and Draconic Resilience", () => {
  assert.deepEqual(extras(), {});
  assert.deepEqual(extras({ feats: [{ id: "1", name: "Tough" }] }), { Tough: 8 });
  for (const race of ["Dwarf", "Hill Dwarf", "trpaslík"]) assert.deepEqual(extras({ values: { race } }), { Dwarf: 4 }, race);
  for (const race of ["Mountain Dwarf", "Duergar", "Gray dwarf", "Elf", ""]) assert.deepEqual(extras({ values: { race } }), {}, race);
  assert.deepEqual(extras({ values: { race: "Human (Innistrad; Stensia)" } }), { Tough: 8 });
  const details = [{ name: "Sorcerer", features: [], subclass: { name: "Dragon", features: [{ name: "Draconic Resilience", level: 3 }] } }];
  assert.deepEqual(extras({ details, picks: [{ level: 2 }] }), {});
  assert.deepEqual(extras({ details, picks: [{ level: 3 }] }), { "Draconic Resilience": 3 });
});

test("Tough written only in the player's texts counts too, toughness doesn't", () => {
  const index = { feats: [{ name: "Tough", source: "PHB", edition: "2014" }], books: [{ code: "PHB", name: "P" }], classes: [] };
  assert.deepEqual(extras({ index, values: { feats: "Tough" } }), { Tough: 8 });
  assert.deepEqual(extras({ index, values: { feats: "Toughness of stone" } }), {});
});

test("Boon of Fortitude gives 40 HP once", () => {
  const at = (level) => hpExtras({ values: {}, feats: [{ name: "Boon of Fortitude" }], index: null, picks: [], details: [], level });
  assert.deepEqual(at(19), [{ name: "Boon of Fortitude", total: 40 }]);
  assert.deepEqual(at(20), at(19));
});
