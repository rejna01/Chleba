// Invented data in the dataset's format; no text from the books.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { prepareSpells } = require("../rules/spells");

const bolt = (source, more) => ({
  name: "Lamp Bolt", source, page: 7, level: 0, school: "V", time: [{ number: 1, unit: "action" }], range: { type: "point", distance: { type: "feet", amount: 60 } },
  components: { v: true }, duration: [{ type: "instant" }], entries: ["A lamp deals {@damage 2d4} fire damage or {@damage 1d4}."], damageInflict: ["fire", "cold"], hasFluff: true, ...more,
});
const files = [
  { spell: [bolt("PHB"), { ...bolt("PHB"), name: "Glow", level: 1, entries: ["It glows."], damageInflict: undefined }] },
  { spell: [bolt("NEW", { scalingLevelDice: { label: "x", scaling: { 1: "2d4" } } })] },
];
const sources = { PHB: { "Lamp Bolt": { class: [{ name: "Bard", source: "PHB" }], classVariant: [{ name: "Bard", source: "X" }, { name: "Druid", source: "X" }] } } };
const books = { book: [{ source: "PHB", published: "2014-08-19" }, { source: "NEW", published: "2024-09-17" }] };
const { list, texts } = prepareSpells({ files, sources, books });

test("spells with their classes and edition, without texts", () => {
  assert.deepEqual(list.map((s) => [s.name, s.source, s.edition, s.classes]), [
    ["Glow", "PHB", "2014", []],
    ["Lamp Bolt", "NEW", "2024", []],
    ["Lamp Bolt", "PHB", "2014", ["Bard", "Druid"]],
  ]);
  assert.ok(list.every((s) => !("entries" in s) && !("hasFluff" in s) && s.time && s.range && s.components && s.duration));
  assert.deepEqual(list[1].scalingLevelDice.scaling, { 1: "2d4" });
});

test("the first damage of a spell", () => {
  assert.deepEqual(list[2].damage, { dice: "2d4", type: "fire" });
  assert.ok(!("damage" in list[0]));
  const damage = (text) => prepareSpells({ files: [{ spell: [bolt("PHB", { entries: [text] })] }], sources: {} }).list[0].damage;
  assert.deepEqual(damage("It deals {@damage 1d8} fire damage plus your spellcasting ability modifier."), { dice: "1d8", type: "fire", modifier: true });
  assert.deepEqual(damage("It deals {@damage 1d8} fire damage. It heals {@dice 1d4} + your spellcasting ability modifier."), { dice: "1d8", type: "fire" });
});

test("texts by book", () => {
  assert.deepEqual([...texts.keys()].sort(), ["NEW", "PHB"]);
  assert.deepEqual([texts.get("PHB").Glow.entries, texts.get("PHB").Glow.page], [["It glows."], 7]);
});

test("the type is the one written beside the dice, and a flat part stays", () => {
  const damage = (text, damageInflict = ["cold", "fire"]) => prepareSpells({ files: [{ spell: [bolt("PHB", { entries: [text], damageInflict })] }], sources: {} }).list[0].damage;
  assert.deepEqual(damage("It deals {@damage 1d10} Fire damage, then {@damage 2d6} Cold damage."), { dice: "1d10", type: "fire" });
  assert.deepEqual(damage("It deals {@damage 3d8} damage of the chosen type."), { dice: "3d8" });
  assert.deepEqual(damage("It deals {@damage 3d8} Cold, Fire, or Acid damage."), { dice: "3d8" });
  assert.deepEqual(damage("It deals {@damage 10d6 + 40} force damage.", ["force"]), { dice: "10d6", plus: 40, type: "force" });
  assert.equal(damage("It deals {@damage 2d8 + 1d6} damage."), undefined);
});
