import { test } from "node:test";
import assert from "node:assert/strict";
import { spellBook } from "../spells/names.js";
import { recognise, weaponOptions } from "./names.js";
import { damageText, forgetsWeapon, readDc, tidy, weaponRow, writeHit } from "./rows.js";
import { castingAbility, spellAttack } from "./spellAttack.js";

const scaling = { label: "x", scaling: { 1: "1d8", 5: "2d8", 11: "3d8", 17: "4d8" } };
const spell = (name, level, more) => ({ name, source: "XPHB", edition: "2024", level, ...more });
const BOLT = spell("Lamp Bolt", 0, { spellAttack: ["R"], damage: { dice: "1d8", type: "radiant" }, scalingLevelDice: scaling });
const FLAME = spell("Lamp Flame", 0, { savingThrow: ["dexterity"], damage: { dice: "1d8", type: "radiant" }, scalingLevelDice: [scaling, { label: "y", scaling: { 1: "1d12" } }] });
const BALL = spell("Lamp Ball", 3, { savingThrow: ["dexterity"], damage: { dice: "8d6", type: "fire" } });
const HAMMER = spell("Lamp Hammer", 2, { spellAttack: ["M"], damage: { dice: "1d8", type: "force", modifier: true } });
const WHIP = spell("Thorn Whip", 0, { spellAttack: ["M"], damage: { dice: "1d6", type: "piercing" } });
const CLOUD = spell("Cloud of Daggers", 2, { damage: { dice: "4d4", type: "slashing" } });
const STRIKE = spell("Old Strike", 0, {});
const lines = [BOLT, FLAME, BALL, HAMMER, WHIP, CLOUD, STRIKE];
const weapon = (name) => ({ name, source: "XPHB", edition: "2024", ranged: false, simple: true, dice: "1d4", type: "Slashing", properties: [] });
const DRUID = { name: "Druid", ability: "wis" };
const VALUES = { wisdom: "16", charisma: "10", proeficiencyBonus: "+3", level: "5", classAndLevel: "Druid 5", spellcastingAbility: "WIS" };
const data = (values) => ({ values: { ...VALUES, ...values }, weapons: [weapon("Whip"), weapon("Dagger")], items: [], old2014: false, monk: null, styles: new Set(), lines, book: spellBook(lines, false), spells: new Set(lines.map((s) => s.name)), picks: [], details: [] });
const of = (s, values, settings = {}) => {
  const r = spellAttack({ spell: s, settings, values: { ...VALUES, ...values }, picks: [], details: [] });
  return [writeHit(r.hit, ""), damageText(r.damage)];
};
const at = (level) => ({ level, classAndLevel: `Druid ${level}` });
const row = (values) => weaponRow(1, data(values));

test("a spell attack and the damage of a cantrip by level", () => {
  assert.deepEqual([4, 5, 11, 17].map((l) => of(BOLT, at(l))), [["+6", "1d8 Radiant"], ["+6", "2d8 Radiant"], ["+6", "3d8 Radiant"], ["+6", "4d8 Radiant"]]);
  assert.deepEqual(of(HAMMER), ["+6", "1d8+3 Force"]);
  assert.deepEqual(of(BOLT, {}, { hit: 1, damage: 3, extra: "1d4 fire", ability: "charisma" }), ["+4", "2d8+3 Radiant + 1d4 fire"]);
});

test("a save", () => {
  assert.deepEqual(of(FLAME), ["DC 14 Dex", "2d8 Radiant"]);
  assert.deepEqual(of(BALL), ["DC 14 Dex", "8d6 Fire"]);
  assert.deepEqual(["DC 15 dex", "dc15", " DC 15 Dex "].map(readDc), [15, 15, 15]);
  for (const text of ["Int Save15", "DC 13/18/23", "1d20+prof+wis", "15", "", undefined]) assert.equal(readDc(text), null, text);
  const hit = { total: 14, save: "Dex" };
  assert.deepEqual(["DC 15 dex", "DC 15", "", "+6"].map((before) => writeHit(hit, before)), ["DC 14 dex", "DC 14", "DC 14 Dex", "DC 14 Dex"]);
});

test("what can't be read gives no number", () => {
  assert.deepEqual(of(BOLT, { classAndLevel: "", level: "" }), ["+6", null]);
  assert.deepEqual(of(BOLT, { wisdom: "abc" }), [null, "2d8 Radiant"]);
  assert.deepEqual(of(BOLT, { spellcastingAbility: "" }), [null, "2d8 Radiant"]);
  assert.deepEqual(of(HAMMER, { wisdom: "" }), [null, null]);
});

test("the ability spells are cast with", () => {
  const ability = (spellcastingAbility, ...classes) => castingAbility({ values: { spellcastingAbility }, picks: classes.map((c) => ({ name: c.name })), details: classes });
  const [warlock, paladin, ranger] = [["Warlock", "cha"], ["Paladin", "cha"], ["Ranger", "wis"]].map(([name, a]) => ({ name, ability: a }));
  const fighter = { name: "Fighter", subclass: { name: "Knight", ability: "int" } };
  assert.deepEqual(["WIS", "wisdom", "Char", "CHARISMA\n+3"].map((t) => ability(t)), ["wisdom", "wisdom", "charisma", "charisma"]);
  assert.deepEqual([ability("5", warlock), ability("5"), ability("", warlock), ability("", paladin, warlock), ability("", ranger, warlock), ability("", fighter)], ["charisma", null, "charisma", "charisma", null, "intelligence"]);
  assert.deepEqual([ability("WIS / CHA", ranger), castingAbility({ values: {}, picks: [{}], details: ["loading"] })], [null, null]);
});

test("rows: the spell, the weapon, or nothing", () => {
  const name = (text) => recognise(text, data())?.base.name ?? null;
  assert.deepEqual(["Thorn Whip", "Whip", "Cloud of Daggers", "Old Strike", "lamp bolt + int mod", "Lamp Bolt arrow", "Dagger"].map(name), ["Thorn Whip", "Whip", null, null, "Lamp Bolt", null, "Dagger"]);
  assert.equal(row({ weaponName1: "Lamp Bolt" }).hit, "+6");
  assert.equal(recognise("x", { ...data(), base: { name: "Lamp Bolt", source: "XPHB", spell: true } }).spell, BOLT);
  assert.equal(recognise("x", { ...data(), base: { name: "Whip", source: "XPHB", spell: true } }), null);
  assert.equal(weaponRow(1, { ...data({ weaponName1: "Lamp Bolt" }), book: null, lines: [] }).found, null);
});

test("a row set in the window: after a level or a score changes it is offered", () => {
  const _weapons = JSON.stringify({ 1: { base: { name: "Lamp Flame", source: "XPHB", spell: true } } });
  const offers = (more) => row({ weaponName1: "Lamp Flame", _weapons, ...more }).offers;
  assert.deepEqual(offers({ weaponAttackBonus1: "DC 13 dex", weaponDamage1: "1d8 radiant" }), { hit: "DC 14 dex", damage: "2d8 Radiant" });
  assert.deepEqual(offers({ weaponAttackBonus1: "DC 14", weaponDamage1: "2d8" }), { hit: null, damage: null });
  for (const text of ["Int Save15", "DC 13/18/23", "+3"]) assert.equal(offers({ weaponAttackBonus1: text }).hit, null, text);
  assert.deepEqual(row({ weaponName1: "Lamp Flame", weaponAttackBonus1: "DC 13" }).offers, { hit: null, damage: null });
});

test("settings of a weapon aren't used for a spell, and stay out of tidy ones", () => {
  const _weapons = JSON.stringify({ 1: { base: { name: "Whip", source: "XPHB" }, hit: 5 } });
  assert.deepEqual([row({ weaponName1: "Lamp Bolt", _weapons }).hit, row({ weaponName1: "Lamp Bolt", _weapons }).linked], ["+6", false]);
  assert.equal(forgetsWeapon(1, "Lamp Bolt", data({ _weapons })), true);
  assert.deepEqual(tidy({ base: { name: "Lamp Bolt", source: "X", spell: true } }), { base: { name: "Lamp Bolt", source: "X", spell: true } });
});

test("spells to pick, under the weapons", () => {
  const found = weaponOptions({ ...data(), ticked: null, search: "wh" }).lines;
  assert.deepEqual(found.map((l) => [l.name, l.dice, Boolean(l.spell)]), [["Whip", "1d4", false], ["Thorn Whip", "Cantrip", true]]);
  assert.deepEqual(weaponOptions({ ...data(), ticked: null, search: "lamp ba" }).lines.map((l) => l.dice), ["Level 3"]);
  assert.deepEqual(weaponOptions({ ...data(), ticked: null, search: "strike" }).lines.map((l) => l.name), ["Unarmed Strike"]);
});

test("a flat part of the damage, and a type that the player chooses", () => {
  assert.deepEqual(of(spell("Ray", 6, { savingThrow: ["dexterity"], damage: { dice: "10d6", plus: 40, type: "force" } })), ["DC 14 Dex", "10d6+40 Force"]);
  assert.deepEqual(of(spell("Orb", 1, { spellAttack: ["R"], damage: { dice: "3d8" } })), ["+6", "3d8"]);
});

test("another save takes the place of the old one, more of them stay readable", () => {
  assert.deepEqual(["DC 14 Dex", "DC 14 wis", "DC 14 Wisdom", "DC 14"].map((before) => writeHit({ total: 15, save: "Wis" }, before)), ["DC 15 Wis", "DC 15 wis", "DC 15 Wisdom", "DC 15"]);
  assert.equal(readDc("DC 13 Int/Con"), 13);
  assert.equal(writeHit({ total: 14, save: "Int/Con" }, "DC 13 Int/Con"), "DC 14 Int/Con");
});

test("a spell is found by another spelling too", () => {
  const lines = [{ name: "Lamp Bolt", alias: ["Lampbolt"], source: "XPHB", edition: "2024", level: 0, spellAttack: ["R"], damage: { dice: "1d8", type: "fire" } }];
  const found = weaponOptions({ weapons: [], items: [], lines, ticked: null, old2014: false, search: "lampbolt" }).lines;
  assert.deepEqual(found.map((l) => l.name), ["Lamp Bolt"]);
});
