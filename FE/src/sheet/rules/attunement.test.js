import { test } from "node:test";
import assert from "node:assert/strict";
import { attune, ignoresClasses, itemsIn, maxAttuned, offered, remarks } from "./attunement.js";

const ITEMS = [
  { name: "Lamp", source: "DMG", reqAttune: true },
  { name: "Torch of Night", source: "DMG" },
  { name: "Staff of Lamps", source: "DMG", reqAttune: "by a lamp", reqAttuneTags: [{ class: "lamp|tce" }] },
  { name: "Orb of Glow", source: "DMG", reqAttune: "by a creature that glows", reqAttuneTags: [{ class: "lamp" }, { race: "elf" }] },
  { name: "Broom of Dust", source: "DMG" },
  { name: "Broom of Dust", source: "XDMG", reqAttune: true },
  { name: "+1 Rod of Pacts", source: "DMG", reqAttune: "by a lamp", reqAttuneTags: [{ class: "lamp" }] },
  { name: "+2 Rod of Pacts", source: "DMG", reqAttune: "by a lamp", reqAttuneTags: [{ class: "lamp" }] },
  { name: "+2 Ring of Walls", source: "AAA" },
  { name: "Ring of Walls", source: "DMG", reqAttune: true },
  { name: "Cloth of Dwarves", source: "DMG", reqAttune: "by a Dwarf or one with a {@item Belt of Dwarves|XDMG}" },
  { name: "Odd Docent", source: "DMG", reqAttune: "optional" },
];
const options = (more) => ({ items: ITEMS, classes: [], ignores: false, old2014: false, ...more });
const one = (row, more) => remarks([row], options(more))[0];
const names = (text) => itemsIn(text, ITEMS).map((e) => e.name);

const feature = (level, text) => ({ name: "F", level, entries: [{ type: "list", items: [text] }] });
const maker = { name: "Maker", features: [feature(10, "You can attune to up to four magic items at once."), feature(14, "Attune to up to five magic items at once. You ignore all class, race, and level requirements.")] };

test("more than three items only by a feature the character has", () => {
  const at = (level, detail = maker) => [maxAttuned([{ name: "Maker", level }], [detail]), ignoresClasses([{ name: "Maker", level }], [detail])];
  assert.deepEqual([at(9), at(10), at(14)], [[3, false], [4, false], [5, true]]);
  assert.deepEqual(at(20, null), [3, false]);
  assert.deepEqual(at(13, { name: "Thief", features: [], subclass: { features: [feature(13, "You can attune to up to four magic items at once.")] } }), [4, false]);
  assert.equal(maxAttuned([], []), 3);
});

test("what the rules say to an item", () => {
  assert.equal(one("Lamp"), null);
  assert.deepEqual(one("torch of night"), { text: "nepotřebuje attunement", warn: false });
  assert.deepEqual([one("My grandma's thing"), one(""), one(undefined), one("---"), one("Odd Docent")], [null, null, null, null, null]);
  const lamps = (warn) => ({ text: "by a lamp", warn });
  assert.deepEqual(one("Staff of Lamps", { classes: ["Lamp"] }), lamps(false));
  assert.deepEqual(one("Staff of Lamps", { classes: ["Torch"] }), lamps(true));
  assert.deepEqual(one("Staff of Lamps"), lamps(false)); // no class picked
  assert.deepEqual(one("Staff of Lamps", { classes: ["Torch"], ignores: true }), lamps(false));
  assert.equal(one("Orb of Glow", { classes: ["Torch"] }).warn, false); // not only a class may use it
  assert.equal(one("Cloth of Dwarves").text, "by a Dwarf or one with a Belt of Dwarves");
});

test("names as the players write them", () => {
  assert.deepEqual(names("Ring of walls x1, Rod of Pacts; +2 rod of pacts"), ["Ring of Walls", "Rod of Pacts", "+2 Rod of Pacts"]);
  assert.deepEqual(names("+2 Ring of Walls"), ["+2 Ring of Walls"]);
  assert.deepEqual(names("Torch of Nightfall, the Staff of Lampshades"), []);
  // one word only when it stands alone
  assert.deepEqual(names("lamp (od babičky)\n- Lamp x2\nNesu: Lamp"), ["Lamp", "Lamp", "Lamp"]);
  assert.deepEqual(names("Koupit lamp na trhu. The lamp burns"), []);
  assert.equal(one("Rod of Pacts", { classes: ["Torch"] }).warn, true);
});

test("the same item twice", () => {
  const twice = { text: "na dvě kopie se naladit nejde", warn: true };
  assert.deepEqual(remarks(["Lamp", "", "lamp (od babičky)"], options()), [null, null, twice]);
  assert.deepEqual(remarks(["Moje věc", "moje  věc"], options()), [null, twice]);
});

test("the character's edition counts", () => {
  assert.equal(one("Broom of Dust"), null);
  assert.equal(one("Broom of Dust", { old2014: true }).text, "nepotřebuje attunement");
  assert.equal(one("Lamp", { old2014: true }), null);
});

test("items to attune from the player's texts", () => {
  const values = {
    equipment: "Ring of Walls\nTorch of Night", featuresAndTraits: "Attuntment 2/3\nLamp\nStaff of Lamps", attunement1: "lamp", attunement2: "Orb of Glow",
    _inventory: '[{"n":"Broom of Dust"}]', _choices: '{"Maker:1:X":"Broom of Dust\\nRing of Walls"}',
  };
  assert.deepEqual(offered(values, options()), ["Broom of Dust", "Ring of Walls", "Staff of Lamps"]);
  assert.deepEqual(offered({ ...values, _choices: "" }, options()), ["Ring of Walls", "Staff of Lamps"]);
});

test("attuning takes the first empty row and never writes over another", () => {
  const add = (values, max = 3) => attune("Staff of Lamps", max)(values);
  assert.deepEqual(add({ attunement1: "A", attunement3: "B" }), { attunement2: "Staff of Lamps" });
  assert.deepEqual(add({ attunement1: "A", attunement2: "C", attunement3: "B" }), {});
  assert.deepEqual(add({ attunement1: "A", attunement2: "C", attunement3: "B" }, 4), { attunement4: "Staff of Lamps" });
  assert.deepEqual(add({ attunement1: "staff of lamps" }), {});
  assert.deepEqual(add({ attunement1: "---" }), { attunement2: "Staff of Lamps" });
});

test("a row naming two items is about the one that needs attunement", () => {
  assert.equal(one("Torch of Night (Ring of Walls)"), null);
  assert.deepEqual(offered({ attunement1: "Torch of Night (Ring of Walls)", equipment: "Ring of Walls" }, options()), []);
});

test("a feat isn't an item of the same name", () => {
  const values = { featuresAndTraits: "Lamp\nRing of Walls" };
  assert.deepEqual(offered(values, options({ feats: [{ name: "Lamp" }] })), ["Ring of Walls"]);
});
