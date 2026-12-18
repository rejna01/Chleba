import { test } from "node:test";
import assert from "node:assert/strict";
import { changeMany } from "../state/changeMany.js";
import { spellBook } from "./names.js";
import { addSpell, freeCasts, readSpells, setAlways } from "./rows.js";

const spell = (name, level) => ({ name, source: "XPHB", edition: "2024", level });
const BOLT = spell("Lamp Bolt", 1);
const book = spellBook([BOLT, spell("Glow", 0), spell("Dusk", 1)], false);

test("a spell goes to the first row with nothing in it", () => {
  const values = { spellLevel1Spells1: "Dusk", spellLevel1Spells2Prepared: "1.0", spellLevel1Spells3: "\n", spellLevel1Spells3Prepared: "0.0" };
  assert.deepEqual(addSpell(BOLT, book)(values), { spellLevel1Spells3: "Lamp Bolt" });
  assert.deepEqual(addSpell(spell("Glow", 0), book)({ cantrips1: "x" }), { cantrips2: "Glow" });
  assert.deepEqual(addSpell(BOLT, book)({}), { spellLevel1Spells1: "Lamp Bolt" });
});

test("marks switched off for a spell that isn't there any more don't hide the new one's", () => {
  assert.deepEqual(addSpell(BOLT, book)({ spellLevel1Spells1Concentration: "0.0", spellLevel1Spells1Ritual: "" }), { spellLevel1Spells1: "Lamp Bolt", spellLevel1Spells1Concentration: "" });
});

test("a spell that is there already isn't added again", () => {
  assert.deepEqual(addSpell(BOLT, book)({ spellLevel1Spells4: "lamp bolt (1x free)" }), {});
  assert.deepEqual(addSpell(BOLT, book)({ spellLevel2Spells1: "Lamp Bolt" }), { spellLevel1Spells1: "Lamp Bolt" });
});

test("a row filled on another device meanwhile isn't overwritten", async () => {
  const server = { spellLevel1Spells1: "Dusk" };
  const fetchFn = async (url, { body }) => {
    const { changes } = JSON.parse(body);
    const differs = changes.filter((c) => (server[c.nameOfField] ?? "") !== c.expected);
    if (!differs.length) changes.forEach((c) => (server[c.nameOfField] = c.value));
    return { ok: !differs.length, status: differs.length ? 409 : 200, json: async () => ({ current: Object.fromEntries(differs.map((c) => [c.nameOfField, server[c.nameOfField]])) }) };
  };
  await changeMany({ char: "x", values: {}, change: addSpell(BOLT, book), fetchFn });
  assert.deepEqual(server, { spellLevel1Spells1: "Dusk", spellLevel1Spells2: "Lamp Bolt" });
});

test("spells always prepared, and what isn't understood", () => {
  assert.deepEqual([readSpells("{"), readSpells("[]"), readSpells('{"always":{"a":true,"b":1}}')], [{ always: {} }, { always: {} }, { always: { a: true } }]);
  const set = (raw, name, value) => JSON.parse(setAlways(name, value)({ _spells: raw })._spells);
  assert.deepEqual(set('{"new":1,"always":{"dusk":false}}', "Hunter’s Lamp", true), { new: 1, always: { dusk: false, "hunters lamp": true } });
  assert.deepEqual(set('{"always":{"dusk":false}}', "Dusk", undefined), { always: {} });
  assert.deepEqual(setAlways("Dusk", undefined)({}), {});
});

test("the counter of a spell's free casts", () => {
  const counter = { id: "a", own: true, name: "x", spell: "Lamp Bolt" };
  const other = { id: "b", own: true, name: "Lamp Bolt" };
  const of = (text, spell = null) => freeCasts([other, counter], text, spell)?.id;
  assert.deepEqual([of("lamp bolt (1x)"), of("Lampbolt", BOLT), of("Lamp Bolt arrow"), of("Dusk"), of("")], ["a", "a", undefined, undefined, undefined]);
});
