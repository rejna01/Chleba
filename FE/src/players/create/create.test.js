// Invented classes and species; no text from the books.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY, bonusPlaces, bonusSource, bonuses, change, featChoices, isEmpty, readDraft, skillChoices, toggleSkill } from "./draft.js";
import { createFields, proficiencyText } from "./fields.js";
import { SHORTS, assign, pointsLeft, scoresProblem, withBonus } from "./scores.js";
import { calculate } from "../../sheet/calculate.js";
import { currentClasses } from "../../sheet/rules/classes.js";
import { raiseHitDice } from "../../sheet/rules/raise.js";

const all = (...n) => Object.fromEntries(SHORTS.map((id, i) => [id, String(n[i])]));
const some = (over) => ({ fixed: [], choose: [], ...over });
const ANY = { from: SHORTS, amounts: [2, 1] };

const index = {
  books: [], classes: [],
  feats: [{ name: "Tough", source: "XPHB", edition: "2024" }, { name: "Quick", source: "XPHB", edition: "2024", gain: { from: ["dex"], amount: 1, max: 20 } }],
};
const start = (over) => ({ saves: ["str", "dex"], skills: some({ choose: [{ from: ["stealth", "survival", "athletics"], count: 2 }] }), armor: ["light", "shield"], weapons: ["Simple weapons"], tools: [], equipment: null, ...over });
const rows = (...first) => [first, ...Array(19).fill([2])];
const scout = { name: "Scout", source: "XPHB", edition: "2024", hd: 10, features: [], start: start() };
const seer = { name: "Seer", source: "XPHB", edition: "2024", hd: 6, caster: "full", ability: "wis", slots: rows(2), features: [], start: start({ saves: ["int", "wis"], skills: some({ choose: [{ from: ["arcana", "insight"], count: 1 }] }), armor: [] }) };
const elf = { name: "Elfkin (Wood)", source: "XPHB", edition: "2024", bonus: [], skills: some({ choose: [{ from: ["insight", "perception"], count: 1 }] }), feats: some(), languages: [], tools: [], weapons: [], armor: [], speed: "35", traits: ["Darkvision", "Trance"] };
const dwarf = { ...elf, name: "Dwarf (Hill)", edition: "2014", source: "PHB", speed: "25", bonus: [{ fixed: { con: 2, wis: 1 }, choose: [] }], skills: some({ fixed: ["survival"] }), languages: ["Common", "Dwarvish"], traits: ["Toughness"], armor: ["medium"] };
const guide = {
  name: "Keeper", source: "XPHB", edition: "2024", bonus: [[2, 1], [1, 1, 1]].map((amounts) => ({ fixed: {}, choose: [{ from: ["dex", "con", "wis"], amounts }] })),
  skills: some({ fixed: ["stealth", "survival"] }), feats: some({ fixed: [{ name: "Tough", source: "XPHB" }] }), languages: [], tools: ["Map Tools"], weapons: [], armor: [], speed: null, traits: [],
};
const NOTHING = { detail: null, species: null, background: null };
const make = (draft, data) => createFields({ draft: { ...EMPTY, ...draft }, index, data: { ...NOTHING, ...data } });

test("point buy and the standard array", () => {
  assert.deepEqual([pointsLeft(all(8, 8, 8, 8, 8, 8)), pointsLeft(all(15, 15, 15, 8, 8, 8))], [27, 0]);
  assert.equal(scoresProblem("points", all(15, 15, 15, 8, 8, 8)), "");
  for (const bad of [all(16, 8, 8, 8, 8, 8), all(7, 8, 8, 8, 8, 8), all(15, 15, 15, 9, 8, 8)]) assert.ok(scoresProblem("points", bad));
  assert.equal(scoresProblem("standard", { str: "15", dex: "" }), "");
  assert.ok(scoresProblem("standard", { str: "15", dex: "15" }));
  assert.deepEqual(["31", "0", "abc", "1.5"].map((str) => Boolean(scoresProblem("own", { str }))), [true, true, true, true]);
  assert.deepEqual(assign({ str: "15", dex: "14" }, "dex", "15"), { str: "14", dex: "15" });
  assert.deepEqual(assign({ str: "15" }, "dex", "15"), { str: "", dex: "15" });
  assert.deepEqual([withBonus(19, 2), withBonus(24, 2), withBonus(15, 1), withBonus(null, 2), withBonus(2, -4)], [20, 24, 16, null, 1]);
});

test("who gives the bonuses", () => {
  const data = { ...NOTHING, species: dwarf, background: guide };
  const picks = { "0:0": "dex", "0:1": "con" };
  assert.deepEqual(bonuses({ ...EMPTY, bonus: { at: 0, picks } }, data), { dex: 2, con: 1 }); // not the dwarf's
  assert.deepEqual(bonuses({ ...EMPTY, bonus: { at: 1, picks } }, data), { dex: 1, con: 1 });
  assert.deepEqual(bonuses({ ...EMPTY, edition: "2014", bonus: { at: 0, picks } }, data), { con: 2, wis: 1 });
  const own = { ...data, background: { name: "Mine", own: true } };
  assert.deepEqual([bonusSource(EMPTY, own).free, bonusSource(EMPTY, own).alternatives[0].choose[0]], [true, ANY]);
  assert.deepEqual(bonusSource(EMPTY, { ...data, background: null }).alternatives, []);
  assert.equal(bonusSource(EMPTY, { ...data, background: { ...guide, bonus: [] } }).free, true); // a 2014 background with the 2024 rules
  assert.deepEqual(bonusPlaces({ ...EMPTY, bonus: { at: 0, picks: { "0:0": "dex", "0:1": "dex" } } }, data).map((p) => p.picked), ["dex", ""]);
  assert.deepEqual(bonuses({ ...EMPTY, bonus: { at: 0, picks: { "0:0": "cha" } } }, data), {});
});

test("a change drops only what belonged to the old choice", () => {
  const draft = { ...EMPTY, skills: { "cls:0": ["stealth"], "species:0": ["insight"], "extra:0": ["arcana"] }, feats: { "species:0": { name: "Quick", source: "XPHB" } }, bonus: { at: 1, picks: { "0:0": "dex" } }, scores: { str: "15" } };
  assert.deepEqual(change(draft, "cls", null).skills, { "species:0": ["insight"], "extra:0": ["arcana"] });
  assert.deepEqual(change(draft, "cls", null).bonus, draft.bonus);
  const species = change(draft, "species", null);
  assert.deepEqual([species.skills, species.feats, species.bonus], [{ "cls:0": ["stealth"] }, {}, draft.bonus]);
  assert.deepEqual(change(draft, "background", null).bonus, EMPTY.bonus);
  assert.deepEqual(change({ ...draft, edition: "2014" }, "species", null).bonus, EMPTY.bonus);
  assert.deepEqual(change(draft, "edition", "2014").bonus, EMPTY.bonus);
  assert.deepEqual([change(draft, "method", "points").scores.cha, change(draft, "method", "own").scores], ["8", { str: "15" }]);
});

test("skills: nobody has one twice", () => {
  const data = { detail: scout, species: dwarf, background: guide };
  const { fixed, groups } = skillChoices({ ...EMPTY, skills: { "cls:0": ["survival", "athletics", "stealth"], "extra:0": ["stealth", "athletics"] } }, data);
  assert.deepEqual(fixed, ["survival", "stealth"]);
  const [cls, extra] = groups;
  assert.deepEqual([cls.picked, cls.from, cls.count], [["athletics"], ["athletics"], 1]); // only that one is left
  assert.deepEqual([extra.picked, extra.count, extra.from.includes("athletics"), extra.from.length], [[], 1, false, 15]);
  const draft = toggleSkill(EMPTY, extra, "arcana");
  assert.deepEqual(draft.skills, { "extra:0": ["arcana"] });
  const full = skillChoices(draft, data).groups[1];
  assert.equal(toggleSkill(draft, full, "history"), draft);
  assert.deepEqual(toggleSkill(draft, full, "arcana").skills, { "extra:0": [] });
});

test("a whole character", () => {
  const draft = {
    name: "Mira", edition: "2024", method: "standard", scores: all(13, 15, 14, 8, 12, 10), bonus: { at: 0, picks: { "0:0": "dex", "0:1": "con" } },
    skills: { "cls:0": ["athletics"], "species:0": ["perception"] },
  };
  const { fields, skipped, todo } = make(draft, { detail: scout, species: elf, background: guide });
  const expected = {
    classAndLevel: "Scout 1", race: "Elfkin (Wood)", background: "Keeper", Speed: "35", proeficiencyBonus: "+2",
    strength: "13", dexterity: "17", constitution: "15", intelligence: "8", wisdom: "12", charisma: "10", dexterityBonus: "3", intelligenceBonus: "-1",
    savingThrowStrength: "3", savingThrowDexterity: "5", savingThrowConstitution: "2", strengthCheckbox: "1.0", dexterityCheckbox: "1.0",
    stealth: "5", stealthCheckbox: "1.0", athletics: "3", perception: "3", arcana: "-1", initiative: "3", passiveWisdom: "13",
    currentHitPointsMaximum: "14", currentHitPoints: "14", totalHitDice: "1d10", hitDice: "1d10", armorTrainingLight: "1.0", armorTrainingShields: "1.0",
    otherProficienciesAndLanguages: "Languages: Common, 2 standard languages of your choice\nArmor: Light, Shields\nWeapons: Simple weapons\nTools: Map Tools",
    featuresAndTraits: "Elfkin (Wood): Darkvision, Trance\nFeats: Tough",
  };
  for (const [id, value] of Object.entries(expected)) assert.equal(fields[id], value, id);
  assert.deepEqual(JSON.parse(fields._feats), [{ id: "start1", name: "Tough", source: "XPHB", level: 1 }]);
  for (const id of ["constitutionCheckbox", "arcanaCheckbox", "spellcastingClass", "spellLevel1Total", "spellSaveDC", "_books", "armorClass", "equipment", "gp"]) assert.equal(id in fields, false, id);
  assert.deepEqual(calculate(fields), {});
  assert.deepEqual(currentClasses(fields), [{ name: "Scout", source: "XPHB", sub: null, subSource: null, level: 1 }]);
  assert.equal(raiseHitDice(fields.hitDice, 1, 10, true), "2d10");
  assert.deepEqual(skipped, []);
  assert.ok(todo.some((t) => t.startsWith("Armor Class")));
});

test("the 2014 rules, a dwarf and a caster", () => {
  const draft = { edition: "2014", method: "own", scores: all(10, 10, 1, 10, 15, 10) };
  const { fields, skipped, todo } = make(draft, { detail: seer, species: dwarf, background: { ...guide, feats: some() } });
  assert.deepEqual([fields.constitution, fields.wisdom, fields.currentHitPointsMaximum], ["3", "16", "3"]); // 6 - 4 + 1 for the dwarf
  assert.deepEqual(
    [fields.spellcastingClass, fields.spellcastingAbility, fields.spellLevel1Total, fields.spellcastingModifier, fields.spellSaveDC, fields.spellAttackBonus],
    ["Seer", "WIS", "2", "3", "13", "5"],
  );
  assert.match(fields.otherProficienciesAndLanguages, /^Languages: Common, Dwarvish\nArmor: Medium\n/);
  assert.deepEqual(skipped, ["Skills (zbývá vybrat 2)"]); // survival is given twice
  assert.ok(todo.includes("Kouzla"));
  assert.equal(make({ method: "own", scores: { con: "1" } }, { detail: { ...seer, hd: 4 } }).fields.currentHitPoints, "1");
});

test("slots: a warlock has them, a half caster without any at level 1 doesn't", () => {
  const pact = { ...seer, slots: undefined, caster: undefined, pact: Array(20).fill([1, 1]), ability: "cha" };
  assert.equal(make({}, { detail: pact }).fields.spellLevel1Total, "1");
  const half = make({ method: "own", scores: all(10, 10, 10, 10, 14, 10) }, { detail: { ...seer, caster: "1/2", slots: rows(0) } }).fields;
  assert.deepEqual(Object.keys(half).filter((id) => id.startsWith("spell")), []);
});

test("feats: chosen ones, and ones that raise an ability", () => {
  const human = { ...elf, feats: some({ choose: [{ category: "Origin", count: 2 }] }) };
  const draft = { feats: { "species:1": { name: "Quick", source: "XPHB" } } };
  const groups = featChoices({ ...EMPTY, ...draft }, { ...NOTHING, species: human }).groups;
  assert.deepEqual(groups.map((g) => [g.id, g.category, g.picked?.name]), [["species:0", "Origin", undefined], ["species:1", "Origin", "Quick"]]);
  const { fields, skipped, todo } = make(draft, { species: human });
  assert.deepEqual([JSON.parse(fields._feats).map((f) => f.name), skipped.includes("Feat"), todo.includes("Feat Quick: zvýšení ability")], [["Quick"], true, true]);
});

test("steps left out are left empty", () => {
  assert.deepEqual(make({ name: "Mira" }).fields, {});
  assert.deepEqual(make({ name: "Mira" }).todo, []);
  const cls = make({}, { detail: scout }).fields;
  assert.deepEqual(Object.keys(cls).sort(), [
    "_classes", "armorTrainingLight", "armorTrainingShields", "classAndLevel", "dexterityCheckbox", "hitDice", "otherProficienciesAndLanguages", "proeficiencyBonus", "strengthCheckbox", "totalHitDice",
  ]);
  const partly = make({ method: "own", scores: { dex: "14" } }).fields;
  assert.deepEqual([partly.dexterityBonus, partly.stealth, partly.initiative, "strengthBonus" in partly, "passiveWisdom" in partly], ["2", "2", "2", false, false]);
  const own = make({}, { species: { name: " Moonkin ", own: true }, background: { name: "Baker", own: true } });
  assert.deepEqual([own.fields.race, own.fields.background, "Speed" in own.fields], ["Moonkin", "Baker", false]);
});

test("a class from an older preparation of the data, and what the data says strangely", () => {
  const { fields } = make({ scores: all(15, 14, 13, 12, 10, 8) }, { detail: { ...scout, start: undefined, hd: null } });
  assert.deepEqual([fields.classAndLevel, "currentHitPoints" in fields, "strengthCheckbox" in fields], ["Scout 1", false, false]);
  assert.ok(make({}, { species: { ...elf, unknown: ["skills or tools"] } }).todo.some((t) => t.includes("skills or tools")));
});

test("no field ever says undefined, and none of the player's things is there", () => {
  const classes = [null, scout, seer, { ...scout, start: undefined }];
  const species = [null, elf, dwarf, { name: "X", own: true }];
  const backgrounds = [null, guide, { name: "Y", own: true }];
  const scores = [{}, { con: "12" }, all(15, 14, 13, 12, 10, 8)];
  for (const edition of ["2014", "2024"]) for (const detail of classes) for (const s of species) for (const background of backgrounds) for (const sc of scores) {
    const { fields } = make({ edition, scores: sc }, { detail, species: s, background });
    for (const [id, value] of Object.entries(fields)) {
      assert.equal(typeof value, "string");
      if (!id.startsWith("_")) assert.doesNotMatch(value, /NaN|undefined|null|\[object/, id);
      assert.doesNotMatch(id, /^(equipment|_inventory|_dm|_wallets|[cseg]p|pp)$/);
    }
  }
});

test("the text of proficiencies is the player's once edited", () => {
  const data = { ...NOTHING, detail: scout };
  assert.match(proficiencyText(EMPTY, data), /Weapons: Simple weapons/);
  assert.equal(proficiencyText(EMPTY, NOTHING), "");
  assert.equal(make({ profText: "Jen česky" }, { detail: scout }).fields.otherProficienciesAndLanguages, "Jen česky");
  assert.equal("otherProficienciesAndLanguages" in make({ profText: "" }, { detail: scout }).fields, false);
});

test("a draft kept in the browser", () => {
  const draft = { ...EMPTY, name: "Mira", cls: { name: "Scout", source: "XPHB" }, species: { name: "Mine", own: true }, skills: { "cls:0": ["stealth"] }, feats: { "species:0": { name: "Quick", source: "XPHB" } } };
  assert.deepEqual(readDraft(JSON.stringify(draft)), draft);
  assert.equal("other" in readDraft(JSON.stringify({ ...draft, other: 1 })), false);
  const bad = [null, "", "{", "[]", "null", "5", "{}", ...[{ v: 0 }, { edition: "3" }, { cls: "Scout" }, { cls: { name: "Scout" } }, { scores: { str: 5 } }, { bonus: { at: "0", picks: {} } }, { skills: { a: "stealth" } }, { feats: { a: null } }, { name: 5 }].map((x) => JSON.stringify({ ...draft, ...x }))];
  for (const text of bad) assert.equal(readDraft(text), null, text);
  assert.deepEqual([isEmpty(EMPTY), isEmpty(draft), isEmpty(change(EMPTY, "method", "points")), isEmpty({ ...EMPTY, edition: "2014" })], [true, false, true, true]);
});

test("a subclass chosen at level 1 already is named", () => {
  const says = (subclassLevel) => make({}, { detail: { ...scout, subclassLevel } }).todo.some((t) => t.startsWith("Subclass"));
  assert.deepEqual([1, 3, null, undefined].map(says), [true, false, false, false]);
});

test("the same feat isn't there twice, unless it can be", () => {
  const human = { ...elf, feats: some({ choose: [{ category: "Origin", count: 2 }] }) };
  const pick = (name) => ({ name, source: "XPHB" });
  const feats = (draft, data, again) => {
    const list = index.feats.map((f) => (again ? { ...f, repeatable: true } : f));
    const made = createFields({ draft: { ...EMPTY, feats: draft }, index: { ...index, feats: list }, data: { ...NOTHING, species: human, ...data } });
    return [JSON.parse(made.fields._feats).map((f) => f.name), made.skipped.includes("Feat")];
  };
  const twice = { "species:0": pick("Quick"), "species:1": pick("Quick") };
  assert.deepEqual(feats(twice, {}), [["Quick"], true]);
  assert.deepEqual(feats(twice, {}, true), [["Quick", "Quick"], false]);
  assert.deepEqual(feats({ "species:0": pick("Tough"), "species:1": pick("Quick") }, { background: guide }), [["Tough", "Quick"], true]); // the background gives it
});

test("everyone speaks Common, whatever the data leaves out", () => {
  const languages = (edition, data) => proficiencyText({ ...EMPTY, edition }, { ...NOTHING, ...data }).split("\n").find((l) => l.startsWith("Languages"));
  const priest = { ...guide, languages: ["2 standard languages of your choice"] };
  const silent = { ...elf, edition: "2014" };
  assert.equal(languages("2024", { species: elf, background: priest }), "Languages: Common, 2 standard languages of your choice");
  assert.equal(languages("2024", { species: dwarf }), "Languages: Common, Dwarvish");
  assert.equal(languages("2014", { species: silent }), "Languages: Common, 1 language of your choice");
  assert.equal(languages("2014", { species: silent, background: priest }), "Languages: Common, 1 language of your choice, 2 standard languages of your choice");
  assert.equal(languages("2014", { species: { name: "Mine", own: true } }), undefined);
});

test("point buy is kept once a score is changed, and an attempt without an answer is remembered", () => {
  const points = change(EMPTY, "method", "points");
  assert.deepEqual([isEmpty(points), isEmpty(change(points, "scores", { ...points.scores, str: "15" }))], [true, false]);
  const tried = { ...EMPTY, name: "Mira", tried: "Mira" };
  assert.deepEqual([readDraft(JSON.stringify(tried)), readDraft(JSON.stringify({ ...tried, tried: 5 }))], [tried, null]);
});
