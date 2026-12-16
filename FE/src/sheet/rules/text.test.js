import { test } from "node:test";
import assert from "node:assert/strict";
import { parseText, blockOf } from "./text.js";

const shown = (s) => parseText(s).map((p) => p.text).join("");

test("what a tag shows", () => {
  for (const [tag, expected] of [
    ["{@variantrule Long Rest|XPHB}", "Long Rest"],
    ["{@spell bless|XPHB|Blessing}", "Blessing"],
    ["{@quickref Cover||3||total cover}", "total cover"],
    ["{@quickref difficult terrain||3}", "difficult terrain"],
    ["{@class fighter|phb|Battle Master|Battle Master|phb|2-0}", "Battle Master"],
    ["{@class Hunter|WoW}", "Hunter"],
    ["{@itemProperty L|XPHB|Light}", "Light"],
    ["{@damage 1d10}", "1d10"],
    ["{@dice 1d4|one die}", "one die"],
    ["{@dc 15}", "DC 15"],
    ["{@hit 5}", "+5"],
    ["{@deity Myrkul}", "Myrkul"],
    ["{@deity Chemosh|Dragonlance|X|the goat}", "the goat"],
    ["{@subclass Armorer|Artificer|EFA|EFA}", "Armorer"],
    ["{@subclass Armorer|Artificer|EFA|EFA|the armor}", "the armor"],
    ["{@classFeature Flash|Artificer|EFA|7|EFA}", "Flash"],
    ["{@classFeature Flash|Artificer|EFA|7|EFA|a flash}", "a flash"],
    ["{@subclassFeature Pet|Ranger|XPHB|Beast|XPHB|3|XPHB}", "Pet"],
    ["{@subclassFeature Pet|Ranger|XPHB|Beast|XPHB|3|XPHB|the pet}", "the pet"],
    ["{@filter Wizard spells|spells|class=Wizard}", "Wizard spells"],
    ["{@5etools feat|feats.html}", "feat"],
    ["{@neverseen Thing|X}", "Thing"],
    ["{@book chapter 7|XPHB|7}", "chapter 7"],
    ["{@atk mw}", "Melee Weapon Attack:"],
    ["{@atk mw,rw}", "Melee or Ranged Weapon Attack:"],
    ["{@atk rs}", "Ranged Spell Attack:"],
    ["{@atk m}", "Melee Attack:"],
    ["{@atkr m,r}", "Melee or Ranged Attack Roll:"],
    ["{@h}7", "Hit: 7"],
    ["{@hom}", "Hit or Miss: "],
    ["{@hit -1}", "-1"],
    ["{@actSave dex}", "Dexterity Saving Throw:"],
    ["{@actSaveFail}", "Failure:"],
    ["{@actSaveFailBy 5}", "Failure by 5 or More:"],
    ["{@actSaveSuccess}", "Success:"],
    ["{@actSaveSuccessOrFail}", "Failure or Success:"],
    ["{@actTrigger}", "Trigger:"],
    ["{@actResponse}", "Response:"],
    ["{@recharge 5}", "(Recharge 5–6)"],
    ["{@recharge}", "(Recharge 6)"],
    ["{@chance 40|40 percent|40% chance}", "40 percent"],
    ["{@hitYourSpellAttack}", "your spell attack modifier"],
    ["{@dcYourSpellSave}", "your spell save DC"],
  ])
    assert.equal(shown(`a ${tag} b`), `a ${expected} b`, tag);
});

test("bold and italic, with tags inside", () => {
  assert.deepEqual(parseText("{@b {@spell Bless} now}!"), [{ text: "Bless now", style: "b" }, { text: "!" }]);
  assert.deepEqual(parseText("{@i M}"), [{ text: "M", style: "i" }]);
  assert.equal(shown("{@note see {@dc 10}}"), "see DC 10");
});

test("text that only looks like a tag stays", () => {
  for (const s of ["a {@", "x } y", "{@spell Bless", "{plain}", "100 %", ""]) assert.equal(shown(s), s);
});

const text = (s) => ({ kind: "text", parts: parseText(s) });

test("blocks", () => {
  assert.deepEqual(blockOf("Hi"), text("Hi"));
  assert.deepEqual(blockOf({ type: "entries", name: "{@b Wings}", minLevel: 5, entries: ["Fly."] }), {
    kind: "group", name: "Wings", minLevel: 5, items: [text("Fly.")],
  });
  assert.deepEqual(blockOf({ type: "options", count: 1, entries: ["A"] }), { kind: "group", items: [text("A")] });
  assert.deepEqual(blockOf({ type: "list", items: ["A", { type: "item", name: "B", entry: "b" }] }), {
    kind: "list", items: [text("A"), { kind: "group", name: "B", items: [text("b")] }],
  });
  assert.equal(blockOf({ type: "inset", name: "N", entries: ["q"] }).kind, "quote");
  assert.equal(blockOf({ type: "quote", entries: ["q"], by: "Someone" }).kind, "quote");
  assert.deepEqual(blockOf({ type: "statblock", tag: "item", name: "Blade", source: "X" }), text("Blade"));
});

test("tables", () => {
  const table = {
    type: "table", caption: "C", colLabels: ["{@dice d4}", "Effect"],
    rows: [[{ type: "cell", roll: { min: 1, max: 4 } }, "A"], [{ type: "cell", roll: { exact: 5 } }, { type: "entries", entries: ["B"] }], { type: "row", row: [6, "C"] }],
  };
  assert.deepEqual(blockOf(table), {
    kind: "table", name: "C", head: ["d4", "Effect"],
    rows: [[text("1–4"), text("A")], [text("5"), { kind: "group", items: [text("B")] }], [text("6"), text("C")]],
  });
});

test("a table's footnotes follow it", () => {
  const b = blockOf({ type: "table", rows: [["A*"]], footnotes: ["* {@i why}"] });
  assert.deepEqual(b.notes, [{ kind: "text", parts: parseText("* {@i why}") }]);
});

test("save DC and attack lines", () => {
  assert.equal(
    blockOf({ type: "abilityDc", name: "Spell", attributes: ["wis"] }).parts[0].text,
    "Spell save DC = 8 + proficiency bonus + Wisdom modifier",
  );
  assert.equal(
    blockOf({ type: "abilityAttackMod", name: "Spell", attributes: ["int", "cha"] }).parts[0].text,
    "Spell attack modifier = proficiency bonus + Intelligence or Charisma modifier",
  );
});

test("unknown and damaged blocks never throw", () => {
  assert.deepEqual(blockOf({ type: "hologram", name: "H", entries: ["x"] }), { kind: "group", name: "H", items: [text("x")] });
  assert.deepEqual(blockOf({ type: "hologram", name: "H" }), text("H"));
  for (const bad of [null, undefined, {}, { type: "list" }, { type: "table" }, { type: "entries" }, { type: "abilityDc" }, 5, true, []])
    assert.doesNotThrow(() => blockOf(bad), JSON.stringify(bad));
  assert.equal(blockOf(null), null);
  assert.equal(blockOf({ type: "hologram" }), null);
});
