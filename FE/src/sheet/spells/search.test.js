import { test } from "node:test";
import assert from "node:assert/strict";
import { spellClasses, spellLines } from "./search.js";

const spell = (name, level, classes, source = "XPHB", school = "V") => ({ name, level, classes, source, school, edition: source === "PHB" ? "2014" : "2024" });
const LINES = [spell("Lamp Bolt", 1, ["Bard"]), spell("Lamp Bolt", 1, ["Bard"], "PHB"), spell("Bolt", 1, ["Druid"]), spell("Glow", 0, ["Bard"], "XPHB", "A"), spell("Dusk", 2, ["Druid"], "OLD"), spell("Boltless", 3, [], "XPHB")];
const ticked = new Set(["XPHB", "PHB"]);
const find = (more) => spellLines({ lines: LINES, old2014: false, ticked, classes: [], level: null, school: "", search: "", have: () => false, ...more });
const names = (more) => find(more).lines.map((l) => l.spell.name);

test("by level and name, each once, other books only counted", () => {
  assert.deepEqual(names(), ["Glow", "Bolt", "Lamp Bolt", "Boltless"]);
  assert.equal(find().hidden, 1);
  assert.deepEqual(names({ ticked: null }), ["Glow", "Bolt", "Lamp Bolt", "Dusk", "Boltless"]);
  assert.equal(find({ old2014: true, search: "lamp" }).lines[0].spell.source, "PHB");
  assert.equal(find({ ticked: new Set(["PHB"]), search: "lamp" }).lines[0].spell.source, "PHB");
});

test("class, level, school and text", () => {
  assert.deepEqual([names({ classes: ["Bard"] }), names({ classes: ["Bard", "Druid"], level: 1 }), names({ level: 0 }), names({ school: "A" })], [["Glow", "Lamp Bolt"], ["Bolt", "Lamp Bolt"], ["Glow"], ["Glow"]]);
  assert.deepEqual(names({ lines: [{ ...LINES[3], alias: ["Shine on"] }], search: "shineon" }), []);
  assert.deepEqual(names({ lines: [{ ...LINES[3], alias: ["Shine on"] }], search: "shine" }), ["Glow"]);
  assert.deepEqual(names({ search: " BOLT" }), ["Bolt", "Lamp Bolt", "Boltless"]);
  assert.deepEqual(names({ search: "l", level: 1 }), ["Lamp Bolt", "Bolt"]);
  assert.equal(find({ classes: ["Druid"] }).hidden, 1);
  assert.deepEqual(find({ search: "nothing" }), { lines: [], more: 0, hidden: 0 });
});

test("what the character has is marked; a long list is cut", () => {
  assert.deepEqual(find({ have: (s) => s.name === "Glow" }).lines.map((l) => l.have), [true, false, false, false]);
  const many = Array.from({ length: 130 }, (_, i) => spell(`Lamp ${i}`, 1, []));
  assert.deepEqual([find({ lines: many }).lines.length, find({ lines: many }).more], [100, 30]);
});

test("whose spells a character is offered", () => {
  const caster = { slots: [[2]] };
  const of = (...all) => spellClasses(all.map(([name, , sub]) => ({ name, sub })), all.map(([name, detail]) => ({ name, ...detail })));
  assert.deepEqual(of(["Ranger", caster], ["Warlock", { pact: [[1, 1]] }]), ["Ranger", "Warlock"]);
  assert.deepEqual([of(["Fighter", {}, "Eldritch Knight"]), of(["Rogue", {}, "Arcane Trickster"]), of(["Fighter", {}]), of(["Wizard", caster], ["Fighter", {}, "Eldritch Knight"])], [["Wizard"], ["Wizard"], [], ["Wizard"]]);
  assert.deepEqual(spellClasses([{ name: "Ranger" }], [null]), []);
});
