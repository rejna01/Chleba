import { test } from "node:test";
import assert from "node:assert/strict";
import { changeMany } from "../state/changeMany.js";
import { addWeapon, clearRow, damageText, firstFree, forgetsWeapon, notesText, readNumber, readWeapons, rowCells, sameRow, setRow, tidy, weaponRow, writeHit } from "./rows.js";

const weapon = (name, more) => ({ name, source: "XPHB", edition: "2024", ranged: false, simple: false, dice: "1d8", type: "Piercing", properties: [], ...more });
const WEAPONS = [weapon("Lamp sword"), weapon("Lamp bow", { ranged: true })];
const base = { name: "Lamp sword", source: "XPHB" };
const SCORES = { strength: "16", dexterity: "10", proeficiencyBonus: "+4" }; // +7, 1d8+3
const linked = (more) => JSON.stringify({ 1: { base, ...more } });
const row = (values, i = 1) => weaponRow(i, { values: { ...SCORES, ...values }, weapons: WEAPONS, items: [], old2014: false, monk: null, styles: new Set() });

test("numbers in the players' own forms", () => {
  assert.deepEqual(["8", "+8", "1d20+8", " 1d20 + 8 ", "1d20-1", "−1"].map(readNumber), [8, 8, 8, 8, -1, -1]);
  for (const text of ["1d20+prof+str", "DC 16 dex", "4/7", "MAD+3", "1d6+3", "+7\n+2", "7 (10)", "", undefined]) assert.equal(readNumber(text), null, text);
  assert.deepEqual([writeHit({ total: 8 }, "1d20+7"), writeHit({ total: 8 }, "7"), writeHit({ total: 8 }, "+7"), writeHit({ total: 8 }, ""), writeHit({ total: -1 }, "1d20+3"), writeHit({ total: -1 }, "3"), writeHit({ total: 0 }, "")], ["1d20+8", "8", "+8", "+8", "1d20-1", "-1", "+0"]);
  assert.equal(writeHit({ total: null }, ""), null);
});

test("damage in words", () => {
  const d = (dice, total, extra = "") => damageText({ dice, total, type: "Piercing", extra });
  assert.deepEqual([d("1d8", 5), d("1d8", 0), d("1d8", -1), d("1d8", 5, "1d8 fire"), d("1d8", 5, "+ 1d8 fire"), d(null, 4), d(null, -1)], [
    "1d8+5 Piercing", "1d8 Piercing", "1d8-1 Piercing", "1d8+5 Piercing + 1d8 fire", "1d8+5 Piercing + 1d8 fire", "4 Piercing", "0 Piercing",
  ]);
  assert.deepEqual([d("1d8", null), damageText(null)], [null, null]);
});

test("notes: the known mastery and the properties", () => {
  const b = weapon("Lamp", { properties: ["Light", "Thrown"], range: "20/60", mastery: "Nick" });
  assert.equal(notesText(b, true), "Nick, Light, Thrown (20/60)");
  assert.equal(notesText(b, false), "Light, Thrown (20/60)");
  assert.equal(notesText(weapon("Lamp"), true), "");
});

test("a row nobody opened: values for empty cells, nothing offered", () => {
  const r = row({ weaponName1: "Lamp sword", weaponAttackBonus1: "+3" });
  assert.deepEqual([r.linked, r.hit, r.damage, r.offers], [false, "+7", "1d8+3 Piercing", { hit: null, damage: null }]);
  const unknown = row({ weaponName1: "Focus points" });
  assert.deepEqual([unknown.found, unknown.hit, unknown.damage], [null, null, null]);
  assert.equal(row({ weaponName1: "" }).found, null);
});

test("a row set in the window: a changed number is offered", () => {
  const offers = (cells, more) => row({ weaponName1: "Lamp sword", _weapons: linked(more), ...cells }).offers;
  assert.equal(offers({ weaponAttackBonus1: "1d20+6" }).hit, "1d20+7");
  assert.equal(offers({ weaponAttackBonus1: "1d20+7" }).hit, null);
  for (const text of ["1d20+prof+str", "DC 16 dex", ""]) assert.equal(offers({ weaponAttackBonus1: text }).hit, null, text);
  assert.equal(offers({ weaponDamage1: "1d8+2 Piercing" }).damage, "1d8+3 Piercing");
  for (const text of ["1d8+3 Piercing", "1d8+3", "1d8 + 3 pierce", "1d8+2 Piercing\nPush 10", "2d6+strength", ""]) assert.equal(offers({ weaponDamage1: text }).damage, null, text);
  assert.equal(offers({ weaponDamage1: "1d8+2 Piercing + 1d8 fire" }, { extra: "1d8 fire" }).damage, "1d8+3 Piercing + 1d8 fire");
  assert.equal(offers({ weaponAttackBonus1: "+3", strength: "abc" }).hit, null);
});

test("settings belong to the weapon they were made for", () => {
  const is = (name, more) => row({ weaponName1: name, _weapons: linked(more) }).linked;
  assert.deepEqual(["Lamp sword", "Old lamp sword", "Večernice", "Lamp bow", "", " "].map((n) => is(n)), [true, true, false, false, false, false]);
  assert.equal(row({ weaponName1: "Lamp bow", _weapons: linked({ hit: 5 }) }).hit, "+4");
  // a sword the player bases on something else
  assert.deepEqual([is("Lamp bow", { as: "Lamp bow" }), is("Lamp bow", { as: "Moon bow" }), is(" večernice", { as: "Večernice" }), is("Fire Bolt", { as: "Večernice" })], [true, false, true, false]);
  assert.equal(row({ weaponName1: "Večernice", _weapons: linked({ hit: 1, as: "Večernice" }) }).hit, "+8");
  // what it was based on isn't in the data any more
  assert.equal(row({ weaponName1: "Večernice", _weapons: JSON.stringify({ 1: { base: { name: "Gone", source: "X" }, as: "Večernice" } }) }).linked, false);
});

test("stored settings that can't be read", () => {
  for (const raw of [undefined, "", "x", "[]", "5", '{"1":null,"2":{"base":5},"a":{"base":{"name":"A","source":""}}}']) assert.deepEqual(readWeapons(raw), {}, raw);
  const messy = { base, ability: "luck", proficient: "no", magic: "1", hit: 1.5, damage: 2, dice: "1d8; x", extra: 5, styles: { Dueling: true, Archery: "x" }, offHand: true };
  assert.deepEqual(readWeapons(JSON.stringify({ 1: messy })), { 1: { base, damage: 2, styles: { Dueling: true }, offHand: true } });
});

test("writing a row", () => {
  const before = { weaponName1: "Lamp sword", weaponDamage1: "old", _weapons: '{"later":1,"2":{"base":{"name":"B","source":"C"}}}' };
  const write = { settings: { base, proficient: true, hit: 0, extra: " ", styles: {}, twoHands: false, magic: undefined }, cells: { hit: "+7", damage: "1d8+3 Piercing", notes: "Light" } };
  const seen = rowCells(1, before);
  const changes = setRow(1, { ...write, seen })(before);
  assert.deepEqual(JSON.parse(changes._weapons), { later: 1, 2: { base: { name: "B", source: "C" } }, 1: { base } });
  assert.deepEqual([changes.weaponAttackBonus1, changes.weaponDamage1, changes.weaponNotes1, changes.weaponName1], ["+7", "1d8+3 Piercing", "Light", "Lamp sword"]);
  // somebody wrote into the row meanwhile
  for (const more of [{ weaponDamage1: "new" }, { weaponName1: "Lamp bow" }, { _weapons: linked() }]) {
    const now = { ...before, ...more };
    assert.equal(sameRow(1, now, seen), false);
    assert.deepEqual(setRow(1, { ...write, seen })(now), {});
  }
  assert.equal(sameRow(1, { ...before, weaponName2: "x", weaponAttackBonus1: "" }, seen), true);
  // cells that aren't given go along as they are, so the server can tell when they changed elsewhere
  const named = setRow(1, { settings: { base }, name: "Moon", cells: { hit: "+1" }, seen })(before);
  assert.deepEqual([named.weaponName1, named.weaponAttackBonus1, named.weaponDamage1, named.weaponNotes1], ["Moon", "+1", "old", ""]);
});

test("a new weapon goes into the first free row", () => {
  const add = (values) => addWeapon({ settings: { base }, name: "Lamp sword", cells: { hit: "+7" } })(values);
  assert.equal(add({ weaponName1: "a", weaponName3: "b" }).weaponName2, "Lamp sword");
  assert.equal(add({ weaponName1: "a", weaponName2: "c", weaponName3: "b" }).weaponName4, "Lamp sword");
  assert.equal(firstFree({ weaponNotes1: "note", weaponName2: " " }), 2);
  // old settings of an emptied row are replaced
  assert.deepEqual(JSON.parse(add({ _weapons: linked({ hit: 5 }) })._weapons), { 1: { base } });
});

test("an emptied row forgets its weapon", () => {
  assert.deepEqual(clearRow(1)({ _weapons: '{"1":{"base":1},"later":2}' }), { _weapons: '{"later":2}' });
  assert.deepEqual(clearRow(1)({ _weapons: "" }), {});
  assert.deepEqual(clearRow(1)({ _weapons: '{"later":2}' }), {});
});

test("a row with another weapon written over it offers nothing", () => {
  const over = (name) => row({ weaponName1: name, weaponAttackBonus1: "+5", weaponDamage1: "1d10 Fire", _weapons: linked({ as: "Lamp sword", hit: 3 }) });
  assert.deepEqual([over("Fire Bolt").offers, over("Fire Bolt").hit], [{ hit: null, damage: null }, null]);
  assert.equal(over("Lamp sword").offers.hit, "+10");
});

test("a rename on another device is noticed by the save", async () => {
  const before = { weaponName1: "Lamp sword", weaponDamage1: "old" };
  const server = { ...before, weaponName1: "Rapier" };
  const fetchFn = async (url, { body }) => {
    const differs = JSON.parse(body).changes.filter((c) => (server[c.nameOfField] ?? "") !== c.expected);
    const current = Object.fromEntries(differs.map((c) => [c.nameOfField, server[c.nameOfField]]));
    return { ok: !differs.length, status: differs.length ? 409 : 200, json: async () => ({ current }) };
  };
  const change = setRow(1, { settings: { base }, cells: { hit: "+7" }, seen: rowCells(1, before) });
  assert.deepEqual((await changeMany({ char: "x", values: before, change, fetchFn })).stored, { weaponName1: "Rapier" });
});

test("small traces of typing", () => {
  const r = row({ weaponName1: "Lamp sword", weaponDamage1: "1d8+2 Piercing\n", _weapons: linked() });
  assert.equal(r.offers.damage, "1d8+3 Piercing");
  assert.equal(tidy({ base, dice: "1d10 " }).dice, "1d10");
});

test("settings are forgotten once the row is another weapon", () => {
  const forgets = (name) => forgetsWeapon(1, name, { values: { _weapons: linked({ as: "Lamp sword" }) }, weapons: WEAPONS, items: [], old2014: false });
  assert.deepEqual(["Lamp bow", "", "Old lamp sword", "Večernice"].map(forgets), [true, true, false, false]);
  assert.equal(forgetsWeapon(2, "", { values: { _weapons: linked() }, weapons: WEAPONS, items: [] }), false);
});
