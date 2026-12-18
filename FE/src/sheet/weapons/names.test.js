import { test } from "node:test";
import assert from "node:assert/strict";
import { CZECH, czechName, recognise, splitBonus, weaponOptions } from "./names.js";

const weapon = (name, more) => ({ name, source: "XPHB", edition: "2024", ranged: false, simple: false, dice: "1d8", type: "Slashing", properties: [], ...more });
const OLD = { source: "PHB", edition: "2014" };
const WEAPONS = [
  weapon("Lamp sword", { twoHanded: "1d10", properties: ["Versatile"], mastery: "Shine" }),
  weapon("Lamp sword", OLD),
  weapon("Lamp bow", { ranged: true }),
  weapon("Lamp"),
  weapon("Torchpike"),
  ...["Dagger", "Hand Crossbow", "Quarterstaff"].map((n) => weapon(n)),
];
const glow = { name: "Glow", source: "XDMG", type: "M|XPHB", baseItem: "lamp sword|xphb", property: ["F|XPHB"], dmg1: "2d4", dmgType: "R", bonusWeapon: "+2" };
const ITEMS = [{ ...glow, source: "DMG", baseItem: "lamp sword|phb", dmg1: "1d4" }, glow, { name: "Broom of Dust", source: "DMG", type: "R", dmg1: "1d6", dmgType: "B", property: ["T"] }, { name: "Orb", source: "DMG" }];
const data = { weapons: WEAPONS, items: ITEMS, old2014: false };
const brief = (text, more) => {
  const r = recognise(text, { ...data, ...more });
  return r && [r.base.name, r.magic, r.item];
};

test("names of ordinary weapons inside what the player wrote", () => {
  assert.deepEqual(brief("lamp sword"), ["Lamp sword", 0, null]);
  assert.deepEqual(brief("Lamp Sword +1"), ["Lamp sword", 1, null]);
  assert.deepEqual(brief("+2 lampsword"), ["Lamp sword", 2, null]);
  assert.deepEqual(brief("Silent Lamp Bow"), ["Lamp bow", 0, null]);
  assert.deepEqual(brief("Torch pikes"), ["Torchpike", 0, null]);
  assert.deepEqual(brief("Torchpike / Lamp bow"), ["Torchpike", 0, null]);
});

test("Czech names", () => {
  for (const text of ["dýka", "Vrhací dýky", "DÝKA 1"]) assert.deepEqual(brief(text), ["Dagger", 0, null], text);
  assert.deepEqual(brief("Ruční kuše se šípy a"), ["Hand Crossbow", 0, null]);
  assert.deepEqual(brief("krátká hůl"), ["Quarterstaff", 0, null]);
  assert.equal(czechName("obouruční meč"), "Greatsword");
  assert.ok(CZECH.length > 20);
});

test("what isn't surely one weapon isn't guessed", () => {
  for (const text of ["meč", "luk", "kuše", "Shield", "Lampswordfish", "hůlka", "", undefined, "+3"]) assert.equal(brief(text), null, text);
});

test("a magic weapon by its whole name, with its own die and type", () => {
  const r = recognise("Glow", data);
  assert.deepEqual([r.base.name, r.magic, r.item, r.base.dice, r.base.type, r.base.mastery], ["Lamp sword", 2, "Glow", "2d4", "Radiant", "Shine"]);
  assert.deepEqual(r.base.properties, ["Finesse"]);
  assert.equal(recognise("Glow (x2)", { ...data, old2014: true }).base.dice, "1d4");
  assert.deepEqual(brief("Glow +1"), ["Lamp sword", 2, "Glow"]); // never both
  assert.equal(recognise("Broom of Dust", data).base.ranged, true); // without an ordinary one behind it
  assert.equal(brief("Glowworm"), null);
  assert.equal(brief("Orb"), null);
});

test("the character's edition first", () => {
  assert.equal(recognise("lamp sword", data).base.source, "XPHB");
  assert.equal(recognise("lamp sword", { ...data, old2014: true }).base.source, "PHB");
  assert.equal(recognise("torchpike", { ...data, old2014: true }).base.source, "XPHB");
});

test("a base the player chose", () => {
  const named = (base) => recognise("My thing", { ...data, base });
  assert.equal(named({ name: "Lamp bow", source: "XPHB" }).base.name, "Lamp bow");
  assert.equal(named({ name: "Glow", source: "XDMG" }).magic, 2);
  assert.equal(named({ name: "Unarmed Strike", source: "" }).base.name, "Unarmed Strike");
  assert.equal(named({ name: "Gone", source: "X" }), null);
  assert.equal(recognise("My thing +1", { ...data, base: { name: "Lamp bow", source: "XPHB" } }).magic, 1);
});

test("the list to pick from", () => {
  const all = { weapons: WEAPONS, items: ITEMS, ticked: new Set(["XPHB", "PHB", "DMG"]), old2014: false, search: "" };
  const names = (more) => weaponOptions({ ...all, ...more }).lines.map((l) => `${l.name} ${l.source}`.trim());
  assert.deepEqual(names(), ["Dagger XPHB", "Hand Crossbow XPHB", "Lamp XPHB", "Lamp bow XPHB", "Lamp sword XPHB", "Quarterstaff XPHB", "Torchpike XPHB", "Unarmed Strike", "Broom of Dust DMG", "Glow DMG"]);
  assert.equal(weaponOptions({ ...all, search: "lamp sword" }).hidden, 1); // the other edition
  assert.deepEqual(names({ search: "lamp sword", old2014: true }), ["Lamp sword PHB"]);
  assert.deepEqual(names({ search: "glow", ticked: null }), ["Glow DMG", "Glow XDMG"]); // everything
  assert.deepEqual(names({ search: "glow", ticked: new Set(["XDMG", "DMG"]) }), ["Glow XDMG"]);
  assert.deepEqual(names({ search: "dýka" }), ["Dagger XPHB"]);
  const glowing = weaponOptions({ ...all, search: "glow" }).lines[0];
  assert.deepEqual([glowing.magic, glowing.dice, glowing.type], [2, "1d4", "Radiant"]);
  const many = Array.from({ length: 80 }, (_, i) => weapon(`Stick ${i}`));
  assert.equal(weaponOptions({ ...all, weapons: many }).lines.length, 60);
});

test("a magic name of one word counts only alone, before an ordinary weapon never", () => {
  assert.deepEqual(brief("Glow lamp bow"), ["Lamp bow", 0, null]);
  assert.deepEqual(brief("Lamp sword of Glow"), ["Lamp sword", 0, null]);
  assert.equal(brief("Tidal Glow"), null);
  assert.deepEqual(brief("My Broom of Dust"), ["Broom of Dust", 0, "Broom of Dust"]);
});

test("a spell isn't the weapon in its name", () => {
  const spells = new Set(["Thorn Lamp", "Cloud of Daggers"]);
  assert.equal(brief("thorn lamp", { spells }), null);
  assert.equal(brief("Cloud of Daggers (2d6)", { spells }), null);
  assert.deepEqual(brief("Lamp", { spells }), ["Lamp", 0, null]);
  assert.deepEqual(brief("Thorn Lamp", { spells, base: { name: "Lamp", source: "XPHB" } }), ["Lamp", 0, null]);
});

test("dice in a name are no magic bonus", () => {
  assert.deepEqual([brief("Lamp sword +1d6")[1], brief("Lamp sword + 1 d6")[1], brief("Lamp sword +10")[1], brief("Lamp sword (+1)")[1]], [0, 0, 0, 1]);
  assert.deepEqual([splitBonus("+1 longsword"), splitBonus("longsword +1d6")], [{ text: "longsword", bonus: 1 }, { text: "longsword +1d6", bonus: 0 }]);
});
