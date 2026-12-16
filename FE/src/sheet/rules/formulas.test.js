import { test } from "node:test";
import assert from "node:assert/strict";
import { characterNumbers, fillText, formula, signed } from "./formulas.js";

const VALUES = {
  classAndLevel: "Ranger 10 / Druid 2", proeficiencyBonus: "+4", spellAttackBonus: "+8", spellSaveDC: "16", wisdom: "18", charisma: "7 (−2)",
};
const numbers = characterNumbers(VALUES, 3);
const nothing = characterNumbers({}, null);

test("the character's numbers", () => {
  assert.deepEqual([numbers.level, numbers.pb, numbers.spellAttack, numbers.spellDc], [12, 4, 8, 16]);
  assert.deepEqual([numbers.classLevel("ranger"), numbers.classLevel("bard")], [10, null]);
  assert.deepEqual([numbers.modifier("wisdom"), numbers.modifier("charisma"), numbers.modifier("strength"), numbers.modifier("luck")], [4, -2, null, null]);
  assert.equal(characterNumbers({ classAndLevel: "Homebrewer 9" }).pb, 4); // no proficiency written
  const noted = characterNumbers({ spellSaveDC: "14 (8+prof+wis)", spellAttackBonus: "1d20+6", proeficiencyBonus: "+3/4" });
  assert.deepEqual([noted.spellDc, noted.spellAttack, noted.pb], [14, null, null]);
  assert.deepEqual([nothing.level, nothing.pb, nothing.spellAttack, nothing.spellDc], [null, null, null, null]);
});

test("a wording understood as a whole", () => {
  for (const [text, expected] of [
    ["14 + PB (natural armor)", 18],
    ["5 + five times your ranger level (the pet has a number of Hit Dice [d10s] equal to your ranger level)", 55],
    ["4 plus four times your Druid level", 12],
    ["1 + your Wisdom modifier + your ranger level", 15],
    ["13 plus your Charisma modifier", 11],
    ["5 + five times your level", 65],
    ["+1 + PB", 5], ["-1 + PB", 3], ["+2 plus PB", 6], ["+0 plus PB × 2", 8], ["10 + (PB × 2)", 18],
    ["11 + the level of the spell (natural armor)", 14], ["11 + the spell's level", 14],
    ["10 + 1 per spell level", 13], ["30 + 10 for each spell level above 2nd", 40], ["40 + 10 for each spell level above 5", 40],
    ["58", 58],
  ])
    assert.equal(formula(text, numbers), expected, text);
});

test("anything else isn't a number", () => {
  for (const text of [
    "20 (Air only) or 30 (Land and Water only) + 5 for each spell level above 2nd", "11 + the spell's level + 2 (Defender only)",
    "10 (Medium or smaller), 20 (Large), 40 (Huge)", "half the hit point maximum of its summoner", "5 + five times your bard level",
    "5 + many times your ranger level", "13 + your Strength modifier", "—(immune)", "", "PB or 3",
  ])
    assert.equal(formula(text, numbers), null, text);
  for (const text of ["14 + PB", "+1 + PB", "5 + five times your ranger level", "11 + the spell's level"]) assert.equal(formula(text, nothing), null, text);
});

const FILLED = [
  ["{@hit 3} plus PB to hit", "{@hit 7} to hit"],
  ["PB + {@hit 3} to hit", "{@hit 7} to hit"],
  ["{@damage 1d6} plus PB piercing damage", "{@damage 1d6 + 4} piercing damage"],
  ["{@damage 1d8 + 2 + PB} damage", "{@damage 1d8 + 6} damage"],
  ["{@damage 1d8 + 2} plus your Wisdom modifier damage", "{@damage 1d8 + 6} damage"],
  ["{@damage 1d4} plus your Charisma modifier damage", "{@damage 1d4 − 2} damage"],
  ["{@damage 1d8 + 3 + summonSpellLevel} damage", "{@damage 1d8 + 6} damage"],
  ["{@damage 2d10} plus this spell's level Fire", "{@damage 2d10 + 3} Fire"],
  ["{@damage (summonSpellLevel - 1)d6 + 3|9d6 + 3} damage", "{@damage 2d6 + 3} damage"],
  ["{@dice 2d8 + PB} hit points", "{@dice 2d8 + 4} hit points"],
  ["{@hitYourSpellAttack} to hit", "{@hit 8} to hit"],
  ["{@hitYourSpellAttack Bonus equals your spell attack modifier}, reach 5 ft.", "{@hit 8}, reach 5 ft."],
  ["your spell attack modifier to hit", "{@hit 8} to hit"],
  ["DC equals your spell save DC, one creature", "{@dc 16}, one creature"],
  ["(escape DC equal to your spellcasting save DC)", "(escape {@dc 16})"],
  ["DC equals {@dcYourSpellSave}, each", "{@dc 16}, each"],
  ["against your spell save DC", "against {@dc 16}"],
  ["equal to half this spell's level (rounded down)", "equal to 1 (half the spell's level)"],
];

test("parts of a text", () => {
  for (const [text, expected] of FILLED) assert.equal(fillText(text, numbers), expected);
});

test("texts stay as written when a number isn't known, or nothing depends on the character", () => {
  for (const [text] of FILLED) assert.equal(fillText(text, nothing), text);
  for (const text of [
    "PB times per day", "{@damage 1d6} fire damage", "{@damage + 1d6} damage", "{@damage 1d6} + your spellcasting ability modifier",
    "against the caster's spell save DC", "{@hit 5} to hit", "{@damage (summonSpellLevel - 4)d4 + 3|1d4 + 3}",
  ])
    assert.equal(fillText(text, numbers), text);
  // one known and one unknown: only the known one
  assert.equal(fillText("{@damage 1d8 + PB} plus your Strength modifier", numbers), "{@damage 1d8 + 4} plus your Strength modifier");
});

test("signed", () => {
  assert.deepEqual([signed(3), signed(0), signed(-1)], ["+3", "+0", "−1"]);
});
