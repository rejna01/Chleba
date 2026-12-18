import { test } from "node:test";
import assert from "node:assert/strict";
import { spellBook } from "./names.js";
import { preparedCount, speciesSpells } from "./prepared.js";

const spell = (name) => ({ name, source: "XPHB", edition: "2024", level: 1 });
const book = spellBook(["Lamp Mark", "Dark Lamp", "Lamp Bolt", "Glow", "Drake Lamp"].map(spell), false);
const RACES = [
  { name: "Elf", additionalSpells: [
    { name: "Drow", innate: { 3: { daily: { 1: ["glow|xphb"] } }, 5: { daily: { 1: ["dark lamp|xphb"] } } }, known: { 1: ["spark|xphb#c"] } },
    { name: "High Elf", innate: { 5: { daily: { 1: ["step|xphb"] } } }, known: { 1: { _: [{ choose: "level=0" }] } } },
  ] },
  { name: "Lampling", additionalSpells: [{ known: { 1: ["glow"] } }] },
  { name: "Human" },
];
const RANGER = { name: "Ranger", slots: Array(20).fill([2]), prepared: [2, 3, 4, 5, 6, 6, 7, 7, 9, 9], always: [{ level: 1, name: "lamp mark" }], subclass: { name: "Drake", always: [{ level: 3, name: "drake lamp" }, { level: 11, name: "lamp bolt" }] } };
const CLERIC = { name: "Cleric", slots: Array(20).fill([2]), prepared: [4, 5, 6] };
const rows = (...names) => Object.fromEntries(names.flatMap((n, i) => [[`spellLevel1Spells${i + 1}`, n], [`spellLevel1Spells${i + 1}Prepared`, "1.0"]]));
const count = ({ values, picks = [{ name: "Ranger", level: 10 }], details = [RANGER], ...more }) =>
  preparedCount({ values: { classAndLevel: "Ranger 10", ...values }, book, picks, details, feats: [], index: null, races: RACES, resources: [], ...more });
const limit = (picks, details, values) => count({ picks, details, values })?.limit ?? null;

test("ticked spells that count, and the ones always prepared with their source", () => {
  const values = { ...rows("Lamp Mark (3/4x free)", "Dark Lamp (1/1x free)", "Lamp Bolt", "Homebrew", "Drake Lamp", "lamp bolt", "Potion"), race: "Drow", spellLevel2Spells1: "Glow", spellLevel2Spells1Prepared: "0.0", spellLevel3Spells4Prepared: "1.0" };
  assert.deepEqual(count({ values }), {
    counted: ["Lamp Bolt", "Homebrew", "Potion"],
    always: [{ name: "Lamp Mark", from: "Ranger" }, { name: "Dark Lamp", from: "Drow" }, { name: "Drake Lamp", from: "Drake" }],
    limit: 9,
  });
});

test("free casts, feats and the player's own choice", () => {
  const values = rows("Lamp Bolt", "Glow", "Lamp Mark");
  const { counted, always } = count({
    values: { ...values, _spells: '{"always":{"lamp mark":false}}' },
    resources: [{ id: "a", own: true, name: "x", spell: "Lamp Bolt" }],
    feats: [{ id: "1", name: "Lit", source: "X" }],
    index: { feats: [{ name: "Lit", source: "X", always: ["glow"] }] },
  });
  assert.deepEqual([counted, always], [["Lamp Mark"], [{ name: "Lamp Bolt", from: "zdarma" }, { name: "Glow", from: "Lit" }]]);
  assert.deepEqual(count({ values: { ...values, _spells: '{"always":{"lamp bolt":true}}' } }).always[0], { name: "Lamp Bolt", from: "označeno" });
});

test("how many the classes allow", () => {
  const ranger = { name: "Ranger", level: 10 };
  const paladin = { name: "Paladin", slots: [[0], ...Array(19).fill([2])], prepared: { half: true, ability: "cha" } };
  const at = (level, charisma) => limit([{ name: "Paladin", level }], [paladin], { charisma });
  assert.equal(limit([ranger], [RANGER]), 9);
  assert.equal(limit([ranger, { name: "Cleric", level: 3 }], [RANGER, CLERIC]), 15);
  assert.deepEqual([at(5, "16 (+3)"), at(5, "4"), at(5, ""), at(1, "16")], [5, 1, null, null]);
  const fighter = { name: "Fighter" };
  assert.equal(limit([ranger, { name: "Fighter", level: 3 }], [RANGER, fighter]), 9);
  assert.equal(limit([{ name: "Fighter", level: 3 }], [{ ...fighter, subclass: { name: "Knight", slots: Array(20).fill([2]), prepared: [0, 0, 3] } }]), 3);
  assert.equal(limit([{ name: "Fighter", level: 3 }], [fighter]), null);
  // one that casts without a number makes the sum wrong
  assert.equal(limit([ranger, { name: "Bard", level: 3 }], [RANGER, { name: "Bard", slots: Array(20).fill([2]) }]), null);
  assert.equal(limit([ranger, { name: "Warlock", level: 3 }], [RANGER, { name: "Warlock", pact: Array(20).fill([1, 1]) }]), null);
  assert.deepEqual([limit([], []), limit([ranger], [null]), limit([ranger], ["loading"])], [null, null, null]);
});

test("spells of the species", () => {
  const of = (text, level = 10) => speciesSpells(text, RACES, level);
  assert.deepEqual([of("Drow"), of("Elf (drow)"), of("Drow", 4)], [{ from: "Drow", names: ["glow", "dark lamp"] }, { from: "Drow", names: ["glow", "dark lamp"] }, { from: "Drow", names: ["glow"] }]);
  assert.deepEqual(of("High Elf").names, ["step"]);
  assert.deepEqual(of("Lampling"), { from: "Lampling", names: ["glow"] });
  assert.deepEqual(["elf", "Drowned One", "Human", "", undefined].map((t) => of(t).names), [[], [], [], [], []]);
  assert.deepEqual(of("Drow", null).names, []);
});
