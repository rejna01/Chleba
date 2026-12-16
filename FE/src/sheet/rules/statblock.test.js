import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { statblockFor } from "./statblock.js";
import { blockOf } from "./text.js";

const growth = createRequire(import.meta.url)("../../../../BE_dnd/rules/growth.json")["Drake Companion|FTD"];
const PET = {
  name: "Pet", source: "AAA", size: ["S"], type: "dragon", alignment: "neutral",
  ac: { special: "14 + PB (natural armor)" }, hp: { special: "5 + five times your ranger level (a note)".replace("a note", "the pet has a number of Hit Dice [d10s]") },
  speed: { walk: 40 }, scores: { str: 16, dex: 12, con: 15, int: 8, wis: 14, cha: 8 }, saves: { dex: "+1 + PB", wis: "+2 + PB" },
  skills: { "sleight of hand": "+3" }, passive: 12,
  lines: [{ name: "Languages", text: "Draconic" }, { name: "Damage Immunities", special: "as chosen" }],
  sections: [{ title: "Actions", entries: [{ name: "Bite", entries: ["{@atk mw} {@hit 3} plus PB to hit. {@h}{@damage 1d6} plus PB piercing damage."] }] }],
  by: "Ranger", growth,
};
const feature = (name, level) => ({ name, level, entries: [`About ${name}.`] });
const details = [{
  name: "Ranger", features: [],
  subclass: { name: "X", features: [feature("Bond of Fang and Scale", 7), feature("Drake's Breath", 11), feature("Perfected Bond", 15)] },
}];
const ranger = (level, pb, more) => ({ classAndLevel: `Ranger ${level}`, proeficiencyBonus: `+${pb}`, ...more });
const at = (level, pb, companion = { choice: "Fire" }) => statblockFor(PET, { values: ranger(level, pb), companion, details });
const words = (entry) => blockOf(entry.entries[0]).parts.map((p) => p.text).join("");
const bite = (s) => words(s.sections[0].entries[0]);
const detail = (s, name) => s.details.find((d) => d.name === name)?.text;

test("the drake at the levels where it changes, as in the friend's diary", () => {
  for (const [level, pb, ac, hp, size, speed, hit, extra, saves] of [
    [3, 2, "16", 20, "Small", "40 ft.", "+5", "", "DEX +3, WIS +4"],
    [7, 3, "17", 40, "Medium", "40 ft., fly 40 ft.", "+6", " plus 1d6 fire damage", "DEX +4, WIS +5"],
    [10, 4, "18", 55, "Medium", "40 ft., fly 40 ft.", "+7", " plus 1d6 fire damage", "DEX +5, WIS +6"],
    [15, 5, "19", 80, "Large", "40 ft., fly 40 ft.", "+8", " plus 2d6 fire damage", "DEX +6, WIS +7"],
  ]) {
    const s = at(level, pb);
    assert.deepEqual([s.ac, s.hp.max, s.subtitle, s.speed, detail(s, "Saves")], [{ text: ac }, hp, `${size} dragon, neutral`, speed, saves], String(level));
    assert.equal(bite(s), `Melee Weapon Attack: ${hit} to hit. Hit: 1d6 + ${pb} piercing damage${extra}.`);
    assert.equal(s.pb, `+${pb}`);
  }
});

test("the drake's choice", () => {
  assert.equal(detail(at(10, 4), "Damage Immunities"), "Fire");
  const none = at(10, 4, {});
  assert.equal(detail(none, "Damage Immunities"), "as chosen");
  assert.match(bite(none), /plus 1d6 damage \(Draconic Essence\)\.$/);
  assert.equal(none.choice.picked, null);
  assert.equal(none.choice.options.length, 5);
  assert.equal(at(10, 4, { choice: "Cheese" }).choice.picked, null);
});

test("abilities from the class, with its text", () => {
  const own = (level) => at(level, 4).sections.find((s) => s.title === "From your class")?.entries.map((e) => e.name);
  assert.equal(own(3), undefined);
  assert.deepEqual(own(10), ["Bond of Fang and Scale"]);
  assert.deepEqual(own(15), ["Bond of Fang and Scale", "Drake's Breath", "Perfected Bond"]);
  assert.equal(statblockFor(PET, { values: ranger(15, 5), details: [] }).sections.length, 1);
});

test("the right class of two decides, not the character's level", () => {
  const s = statblockFor(PET, { values: { classAndLevel: "Druid 5 / Ranger 3", proeficiencyBonus: "+3" }, details });
  assert.deepEqual([s.hp.max, s.ac.text, s.subtitle], [20, "17", "Small dragon, neutral"]);
});

test("nothing known about the character: wordings, never a wrong number", () => {
  const s = statblockFor(PET, { values: {} });
  assert.deepEqual(s.ac, { text: "14 + PB (natural armor)", unknown: true });
  assert.equal(s.hp.max, null);
  assert.equal(s.hp.unknown, true);
  assert.match(s.hp.text, /^5 \+ five times/);
  assert.equal(detail(s, "Saves"), "DEX +1 + PB, WIS +2 + PB");
  assert.equal(s.subtitle, "Small dragon, neutral");
  assert.doesNotMatch(JSON.stringify(s), /NaN|undefined/);
});

const WOLF = { ...PET, growth: undefined, by: undefined, ac: { text: "12 (natural armor)" }, hp: { average: 11, formula: "2d8 + 2" }, saves: {}, lines: [], cr: "1/4", speed: { walk: 0, swim: 60 } };

test("a creature that depends on nothing", () => {
  const s = statblockFor(WOLF, { values: {} });
  assert.deepEqual([s.ac, s.hp, s.speed, s.cr, s.pb], [{ text: "12 (natural armor)" }, { max: 11, text: "2d8 + 2" }, "0 ft., swim 60 ft.", "1/4", undefined]);
  assert.deepEqual(s.scores[0], { name: "STR", score: 16, bonus: "+3" });
  assert.deepEqual(s.details, [{ name: "Skills", text: "Sleight of Hand +3" }, { name: "Passive Perception", text: "12" }]);
  assert.deepEqual([s.choice, s.spellLevel], [null, null]);
});

test("no tags are left in AC, HP and speed, also beside the player's own numbers", () => {
  const knight = { ...WOLF, ac: { text: "18 ({@item plate armor|phb})" }, hp: { special: "127 ({@dice 17d8 + 51}) reduced" }, speedMore: ["40 ft. (bear form only)"], skillsMore: ["one of Arcana +7"] };
  const s = statblockFor(knight, { values: {} });
  assert.deepEqual([s.ac.text, s.hp.text, s.speed], ["18 (plate armor)", "127 (17d8 + 51) reduced", "0 ft., swim 60 ft., 40 ft. (bear form only)"]);
  assert.equal(s.details[0].text, "Sleight of Hand +3, one of Arcana +7");
  const typed = statblockFor(knight, { values: {}, companion: { typed: { ac: 5, hp: 6 } } });
  assert.deepEqual([typed.ac.byRules, typed.hp.byRules], ["18 (plate armor)", "127 (17d8 + 51) reduced"]);
});

test("the player's own numbers win, the calculated ones are still there", () => {
  const s = at(10, 4, { typed: { ac: 19, hp: 45 } });
  assert.deepEqual([s.ac, s.hp], [{ text: "19", byRules: "18" }, { max: 45, text: "", byRules: 55 }]);
});

test("a summoned creature grows with the level of the spell", () => {
  const spirit = { ...WOLF, spell: "Summon", spellLevel: 2, ac: { special: "11 + the spell's level" }, hp: { special: "30 + 5 for each spell level above 2" } };
  const s = (level) => statblockFor(spirit, { values: {}, companion: level ? { spellLevel: level } : {} });
  assert.deepEqual([s().ac.text, s().hp.max, s().spellLevel], ["13", 30, { from: 2, picked: 2 }]);
  assert.deepEqual([s(4).ac.text, s(4).hp.max, s(4).spellLevel.picked], ["15", 40, 4]);
  assert.equal(s(1).spellLevel.picked, 2);
});

test("a companion typed by hand", () => {
  const own = { ac: "13", hp: "22", speed: "30 ft.", scores: { str: "14", dex: "", con: "x" }, text: "Bites.\n\nBarks." };
  const s = statblockFor(null, { values: {}, companion: { own } });
  assert.deepEqual([s.ac, s.hp.max, s.speed], [{ text: "13" }, 22, "30 ft."]);
  assert.deepEqual(s.scores, [{ name: "STR", score: "14", bonus: "+2" }, { name: "CON", score: "x", bonus: "" }]);
  assert.deepEqual(s.sections, [{ title: "Text", entries: ["Bites.", "Barks."] }]);
  assert.deepEqual(statblockFor(null, { values: {}, companion: { own: {} } }).hp, { max: null, text: "" });
});
