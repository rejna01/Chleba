import { test } from "node:test";
import assert from "node:assert/strict";
import { attack, knowsMasteries, monkOf, stylesOf } from "./attack.js";

const sword = { name: "Lamp sword", source: "XPHB", edition: "2024", ranged: false, simple: false, dice: "1d8", type: "Slashing", properties: [] };
const bent = { ...sword, properties: ["Finesse", "Light"], dice: "1d6" };
const bow = { ...sword, ranged: true };
const both = { ...sword, properties: ["Versatile"], twoHanded: "1d10" };
const dart = { ...bow, properties: ["Finesse", "Thrown"] };
const unarmed = { ...sword, name: "Unarmed Strike", source: "", simple: true, dice: "1", type: "Bludgeoning" };
const VALUES = { strength: "16 (+3)", dexterity: "14\n", charisma: "18", proeficiencyBonus: "+4" };
const of = (base, settings = {}, more = {}) => attack({ base, magic: 0, settings, values: VALUES, monk: null, styles: new Set(), ...more });
const numbers = (a) => [a.hit.total, a.damage.dice, a.damage.total];

test("ability, proficiency, magic and own bonuses", () => {
  assert.deepEqual(numbers(of(sword)), [7, "1d8", 3]);
  assert.deepEqual(numbers(of(bent)), [7, "1d6", 3]);
  assert.deepEqual(numbers(of(bow)), [6, "1d8", 2]);
  assert.deepEqual(numbers(of(dart)), [7, "1d8", 3]); // finesse also when thrown
  assert.deepEqual(numbers(of(sword, { ability: "charisma" })), [8, "1d8", 4]);
  assert.deepEqual(numbers(of(sword, { proficient: false })), [3, "1d8", 3]);
  assert.deepEqual(numbers(of(sword, {}, { magic: 1 })), [8, "1d8", 4]);
  assert.deepEqual(numbers(of(sword, { magic: 0 }, { magic: 1 })), [7, "1d8", 3]);
  assert.deepEqual(numbers(of(sword, { hit: -1, damage: 2 })), [6, "1d8", 5]);
  assert.equal(of(bent, {}, { values: { ...VALUES, strength: "8" } }).ability, "dexterity");
});

test("what the numbers are made of", () => {
  const a = of(sword, { hit: 1 }, { magic: 1 });
  assert.deepEqual(a.hit.parts, [{ name: "STR", n: 3 }, { name: "PB", n: 4 }, { name: "magic", n: 1 }, { name: "navíc", n: 1 }]);
  assert.deepEqual(a.damage.parts, [{ name: "STR", n: 3 }, { name: "magic", n: 1 }]);
  assert.equal(of(sword, { extra: "1d8 fire" }).damage.extra, "1d8 fire");
});

test("the second hand, two hands and an own die", () => {
  assert.equal(of(bent, { offHand: true }).damage.total, 0);
  assert.equal(of(bent, { offHand: true }, { values: { ...VALUES, strength: "8", dexterity: "8" } }).damage.total, -1);
  assert.equal(of(bent, { offHand: true }, { styles: new Set(["Two-Weapon Fighting"]) }).damage.total, 3);
  assert.equal(of(both, { twoHands: true }).damage.dice, "1d10");
  assert.equal(of(both, { twoHands: true, dice: "2d6" }).damage.dice, "2d6");
  assert.equal(of(sword, { twoHands: true }).damage.dice, "1d8");
});

test("fighting styles", () => {
  const styles = new Set(["Archery", "Dueling", "Thrown Weapon Fighting"]);
  assert.equal(of(bow, {}, { styles }).hit.total, 8);
  assert.equal(of(bow, { styles: { Archery: false } }, { styles }).hit.total, 6);
  assert.deepEqual(numbers(of(sword, {}, { styles })), [7, "1d8", 3]);
  assert.equal(of(sword, { styles: { Dueling: true } }, { styles }).damage.total, 5);
  assert.equal(of(sword, { styles: { Dueling: true } }).damage.total, 3); // the style isn't there any more
  assert.deepEqual(of(bow, {}, { styles }).styles, [{ name: "Archery", on: true }]);
  assert.deepEqual(of(dart, {}, { styles }).styles.map((s) => s.name), ["Archery", "Thrown Weapon Fighting"]);
  assert.deepEqual(of(sword, {}, { styles }).styles, [{ name: "Dueling", on: false }]);
});

test("a monk", () => {
  const monk = (cls, old2014 = false) => monkOf({ classAndLevel: cls }, old2014);
  assert.deepEqual(["Monk 1", "Monk 5", "Monk 11", "Monk 17"].map((c) => monk(c).die), ["1d6", "1d8", "1d10", "1d12"]);
  assert.deepEqual(["Monk 1", "Monk 5", "Monk 11", "Monk 17"].map((c) => monk(c, true).die), ["1d4", "1d6", "1d8", "1d10"]);
  assert.deepEqual([monk("Ranger 5"), monk("Monk"), monk("")], [null, null, null]);
  const values = { ...VALUES, dexterity: "18" };
  const stick = { ...sword, simple: true, dice: "1d4" };
  const of5 = (base, old2014 = false) => numbers(of(base, {}, { values, monk: monk("Monk 5", old2014) }));
  assert.deepEqual(of5(stick), [8, "1d8", 4]);
  assert.deepEqual(of5(sword), [7, "1d8", 3]); // martial
  assert.deepEqual(of5({ ...bent, properties: ["Light"] }), [8, "1d8", 4]);
  assert.deepEqual(of5({ ...stick, properties: ["Two-Handed"] }, true), [7, "1d4", 3]);
  assert.deepEqual(of5({ ...stick, properties: ["Two-Handed"] }), [8, "1d8", 4]); // since 2024
  assert.deepEqual(of5({ ...stick, ranged: true }), [8, "1d4", 4]);
  assert.deepEqual(of5({ ...stick, dice: "2d6" }), [8, "2d6", 4]);
});

test("damage without a die", () => {
  assert.deepEqual(numbers(of(unarmed)), [7, null, 4]);
  assert.deepEqual(of(unarmed).damage.parts[0], { name: "základ", n: 1 });
  assert.deepEqual(numbers(of(unarmed, {}, { monk: monkOf({ classAndLevel: "Monk 1" }, true) })), [7, "1d4", 3]);
  assert.equal(of({ ...bow, dice: null }).damage, null); // a net
  assert.equal(of({ ...bow, dice: null }, { dice: "1d4" }).damage.dice, "1d4");
});

test("numbers the sheet doesn't say", () => {
  const none = of(bow, {}, { values: { ...VALUES, dexterity: "abc" } });
  assert.deepEqual([none.hit.total, none.damage.total], [null, null]);
  assert.equal(of(bent, {}, { values: { ...VALUES, dexterity: "" } }).hit.total, null); // which is higher?
  assert.equal(of(sword, {}, { values: { strength: "16", level: "9" } }).hit.total, 7);
  const noPb = of(sword, {}, { values: { strength: "16" } });
  assert.deepEqual([noPb.hit.total, noPb.damage.total], [null, 3]);
  assert.equal(of(sword, { proficient: false }, { values: { strength: "16" } }).hit.total, 3);
});

test("styles from the list, the texts and the notes", () => {
  const index = { books: [], feats: ["Archery", "Dueling", "Lamp"].map((name) => ({ name, source: "XPHB", edition: "2024" })) };
  const found = (values, feats = [], i = index) => [...stylesOf({ values, feats, index: i })];
  assert.deepEqual(found({}, [{ name: "Archery" }, { name: "Lamp" }]), ["Archery"]);
  assert.deepEqual(found({ featuresAndTraits: "Fighting style: Dueling" }), ["Dueling"]);
  assert.deepEqual(found({ classAndLevel: "Ranger 2", _classes: '[{"name":"Ranger","source":"XPHB","level":2}]', _choices: '{"Ranger:2:Fighting Style":"archery"}' }), ["Archery"]);
  assert.deepEqual(found({ featuresAndTraits: "Archery" }, [{ name: "Dueling" }], null), ["Dueling"]);
});

test("who knows masteries", () => {
  const mastery = { name: "Weapon Mastery", level: 1 };
  const knows = (level, features, sub) => knowsMasteries({ picks: [{ level }], details: [{ features, ...(sub && { subclass: { features: sub } }) }] });
  assert.deepEqual([knows(1, [mastery]), knows(2, [{ ...mastery, level: 3 }]), knows(5, [{ name: "Other", level: 1 }])], [true, false, false]);
  assert.equal(knows(3, [], [mastery]), true);
  assert.equal(knowsMasteries({ picks: [{ level: 1 }], details: [null] }), false);
});
