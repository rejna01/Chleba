import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readClassText,
  classText,
  currentClasses,
  suggestClass,
  pickSaves,
  classOptions,
  subclassOptions,
  startLevel,
  saveAll,
} from "./classes.js";

const sub = (name, source, short = name) => ({ name, short, source });
const cls = (name, source, edition, subclasses = []) => ({ name, source, edition, subclassLevel: 3, subclasses });
const index = {
  books: [
    { code: "WoW", name: "World of Warcraft", year: 2026 },
    { code: "RHW", name: "Horrors", year: 2026 },
    { code: "XPHB", name: "Handbook 2024", year: 2024 },
    { code: "FTD", name: "Dragons", year: 2021 },
    { code: "TCE", name: "Cauldron", year: 2020 },
    { code: "PHB", name: "Handbook 2014", year: 2014 },
    { code: "UAx", name: null, year: null },
  ],
  classes: [
    cls("Hunter", "WoW", "2024", [sub("Hunter", "WoW"), sub("Survival", "WoW")]),
    cls("Druid", "WoW", "2024", [sub("Circle of the Stars", "WoW", "Stars")]),
    cls("Druid", "XPHB", "2024", [sub("Circle of Stars", "TCE", "Stars"), sub("Circle of the Stars", "XPHB", "Stars")]),
    cls("Fighter", "XPHB", "2024"),
    cls("Monk", "XPHB", "2024", [sub("Warrior of the Mystic Arts", "AU", "Mystic Arts")]),
    cls("Mystic", "UAx", null),
    cls("Paladin", "XPHB", "2024"),
    cls("Ranger", "PHB", "2014", [sub("Drakewarden", "FTD")]),
    cls("Ranger", "XPHB", "2024", [sub("Drakewarden", "FTD"), sub("Hollow Warden", "RHW")]),
    cls("Rogue", "XPHB", "2024", [sub("Assassin", "PHB"), sub("Assassin", "XPHB"), sub("Thief", "XPHB")]),
    cls("Warlock", "XPHB", "2024"),
    cls("Wizard", "XPHB", "2024", [sub("Order of Scribes", "TCE", "Scribes")]),
  ],
};
const RANGER = { name: "Ranger", source: "XPHB", sub: "Drakewarden", subSource: "FTD", level: 10 };
const bare = (name, level) => ({ name, source: "XPHB", sub: null, subSource: null, level });
const picked = (classAndLevel, list = [RANGER]) => ({ classAndLevel, _classes: JSON.stringify(list) });

test("readClassText", () => {
  for (const [text, expected] of [
    ["Ranger & 10", [["Ranger", 10]]],
    ["Paladin 1/Warlock 2", [["Paladin", 1], ["Warlock", 2]]],
    ["Paladin 1 / Warlock 2", [["Paladin", 1], ["Warlock", 2]]],
    ["Barbarian 1 Thief 10 ", [["Barbarian", 1], ["Thief", 10]]],
    ["Paladin", [["Paladin", null]]],
  ])
    assert.deepEqual(readClassText(text), expected.map(([name, level]) => ({ name, level })), text);
  for (const text of ["Druid, 9 LEVEL UP DODĚLAT", "", undefined, "10"]) assert.equal(readClassText(text), null, text);
});

test("the stored pick follows the level in the text", () => {
  assert.deepEqual(currentClasses(picked("Ranger 11")), [{ ...RANGER, level: 11 }]);
  assert.deepEqual(currentClasses(picked("ranger & 9")), [{ ...RANGER, level: 9 }]);
  assert.deepEqual(currentClasses(picked("Ranger")), [RANGER]); // no level written: the picked one
  const two = [bare("Paladin", 1), bare("Warlock", 2)];
  assert.deepEqual(currentClasses(picked("Paladin 2 / Warlock 2", two)), [{ ...two[0], level: 2 }, two[1]]);
});

test("another class in the text means the pick doesn't apply", () => {
  for (const text of ["Druid 10", "Ranger 5 / Druid 5", "", "Ranger 10 something"])
    assert.equal(currentClasses(picked(text)), null, text);
  for (const raw of ["{oops", "null", "[]", "[5]", '[{"name":"Ranger"}]', undefined])
    assert.equal(currentClasses({ classAndLevel: "Ranger 10", _classes: raw }), null, raw);
});

test("suggestClass reads what players wrote", () => {
  const of = (classAndLevel, subclass) => suggestClass({ classAndLevel, subclass }, index);
  assert.deepEqual(of("Ranger & 10", "Drakewarden"), RANGER);
  assert.deepEqual(of("Hollow Warden Ranger 7"), { ...RANGER, sub: "Hollow Warden", subSource: "RHW", level: 7 });
  assert.deepEqual(of("Wizard, Order of Scribes, 5"), { name: "Wizard", source: "XPHB", sub: "Order of Scribes", subSource: "TCE", level: 5 });
  assert.deepEqual(of("Rogue (9)"), bare("Rogue", 9));
  assert.deepEqual(of("Rogue 9", "assassin"), { ...bare("Rogue", 9), sub: "Assassin", subSource: "XPHB" });
  for (const text of ["Paladin 1/Warlock 2", "Beast Master 8", "Homebrew 3", "Paladin", "", undefined, "Rangers 5", "Ranger 25"])
    assert.equal(of(text), null, text);
});

test("suggestClass uses the level field when the text has none", () => {
  assert.deepEqual(suggestClass({ classAndLevel: "Ranger", level: "10", subclass: "Drakewarden" }, index), RANGER);
});

test("suggestClass prefers the ticked books", () => {
  const v = { classAndLevel: "Druid 9", subclass: "Circle of the Stars" };
  assert.equal(suggestClass(v, index).source, "XPHB");
  assert.equal(suggestClass(v, index).subSource, "XPHB");
  assert.equal(suggestClass({ ...v, _books: '["WoW"]' }, index).source, "WoW");
  // nothing ticked fits: still found, the player decides
  assert.equal(suggestClass({ ...v, _books: "[]" }, index).source, "XPHB");
});

test("a class from an unticked book doesn't spoil the suggestion", () => {
  const found = suggestClass({ classAndLevel: "Mystic Arts Monk 20" }, index);
  assert.equal(found.name, "Monk");
  assert.equal(found.sub, "Warrior of the Mystic Arts");
});

test("removing every class forgets the pick and leaves the texts", () => {
  assert.deepEqual(pickSaves(picked("Ranger 10"), []), { _classes: "" });
  assert.deepEqual(pickSaves({ classAndLevel: "Ranger 10" }, []), {});
});

test("no suggestion when the pick already applies", () => {
  assert.equal(suggestClass(picked("Ranger 11"), index), null);
});

test("pickSaves writes the pick and the text others read, only what changes", () => {
  const v = { classAndLevel: "Ranger & 10", level: "4", subclass: "drake" };
  assert.deepEqual(pickSaves(v, [RANGER]), {
    _classes: JSON.stringify([RANGER]),
    classAndLevel: "Ranger 10",
    level: "",
    subclass: "Drakewarden",
  });
  assert.deepEqual(pickSaves({ ...v, ...pickSaves(v, [RANGER]) }, [RANGER]), {});
  const two = [{ ...bare("Paladin", 1), sub: "Oath", subSource: "X" }, { ...bare("Warlock", 2), sub: "Fiend", subSource: "X" }];
  const saved = pickSaves({}, two);
  assert.equal(saved.classAndLevel, "Paladin 1 / Warlock 2");
  assert.equal(saved.subclass, "Oath / Fiend");
  assert.ok(!("level" in saved));
});

test("without a picked subclass the typed one stays", () => {
  assert.ok(!("subclass" in pickSaves({ subclass: "My own" }, [bare("Ranger", 2)])));
});

test("a saved pick reads back the same", () => {
  for (const list of [[RANGER], [bare("Paladin", 1), bare("Warlock", 2)]])
    assert.deepEqual(currentClasses({ level: "7", ...pickSaves({ level: "7" }, list) }), list);
  assert.equal(classText([RANGER]), "Ranger 10");
});

test("classOptions: ticked books, 2024 first, and how many are hidden", () => {
  const names = (o) => o.classes.map((c) => `${c.name} ${c.source}`);
  const both = classOptions(index, new Set(["PHB", "XPHB"]), "RÁNG");
  assert.deepEqual(names(both), ["Ranger XPHB", "Ranger PHB"]);
  assert.equal(both.hidden, 0);
  const old = classOptions(index, new Set(["PHB"]), "rang");
  assert.deepEqual(names(old), ["Ranger PHB"]);
  assert.equal(old.hidden, 1);
  assert.equal(classOptions(index, new Set(["XPHB"]), "").classes.length, 8);
});

test("subclassOptions", () => {
  const ranger = index.classes.find((c) => c.name === "Ranger" && c.source === "XPHB");
  const o = subclassOptions(ranger, new Set(["RHW"]), "");
  assert.deepEqual(o.subclasses.map((s) => s.name), ["Hollow Warden"]);
  assert.equal(o.hidden, 1);
  assert.equal(subclassOptions(ranger, new Set(["RHW"]), "xyz").hidden, 0);
});

test("a newly picked class starts at the level written for it", () => {
  const two = { classAndLevel: "Paladin 1/Warlock 2" };
  assert.equal(startLevel(two, "Warlock", []), 2);
  assert.equal(startLevel(two, "Rogue", []), 1);
  assert.equal(startLevel({ classAndLevel: "Beast Master 8" }, "Ranger", []), 8); // one text, first pick
  assert.equal(startLevel({ classAndLevel: "Ranger", level: "6" }, "Ranger", []), 6);
  assert.equal(startLevel({ classAndLevel: "Ranger 10" }, "Rogue", [RANGER]), 1);
  for (const text of ["", "Ranger 25", "level 9, HP 40 now"]) assert.equal(startLevel({ classAndLevel: text }, "Druid", []), 1, text);
});

test("the first pick takes the one level in a messy text", () => {
  for (const [text, level] of [["Druid, 9 LEVEL UP", 9], ["Fighter 5 (Battle Master)", 5], ["Wizard 5 lvl", 5]])
    assert.equal(startLevel({ classAndLevel: text }, "Druid", []), level, text);
  assert.equal(startLevel({ classAndLevel: "Druid, 9 LEVEL UP" }, "Rogue", [RANGER]), 1);
});

test("a subclass from the previous pick doesn't stay behind, a typed one does", () => {
  const v = { ...picked("Ranger 10"), subclass: "Drakewarden" };
  assert.equal(pickSaves(v, [bare("Wizard", 10)]).subclass, "");
  assert.equal(pickSaves(v, [{ ...RANGER, sub: null, subSource: null }]).subclass, "");
  assert.equal(pickSaves({ ...v, classAndLevel: "Druid 10" }, [bare("Druid", 10)]).subclass, "");
  assert.ok(!("subclass" in pickSaves({ ...v, subclass: "My own" }, [bare("Wizard", 10)])));
});

test("classes separated by , & or +, in any order", () => {
  for (const text of ["Paladin 1, Warlock 2", "Paladin 1 & Warlock 2", "Paladin 1 + Warlock 2"])
    assert.deepEqual(readClassText(text), [{ name: "Paladin", level: 1 }, { name: "Warlock", level: 2 }], text);
  const two = [bare("Paladin", 1), bare("Warlock", 2)];
  assert.deepEqual(currentClasses(picked("Warlock 3 / Paladin 1", two)), [bare("Warlock", 3), two[0]]);
});

test("homebrew isn't taken for a class from an unticked book", () => {
  assert.equal(suggestClass({ classAndLevel: "Blood Hunter 4" }, index), null);
  assert.equal(suggestClass({ classAndLevel: "Hunter 4" }, index).source, "WoW");
  assert.equal(suggestClass({ classAndLevel: "Survival Hunter 4" }, index).sub, "Survival");
});

test("a damaged subclass in the pick is ignored like any damaged pick", () => {
  assert.equal(currentClasses(picked("Ranger 10", [{ ...RANGER, sub: { a: 1 } }])), null);
  assert.equal(currentClasses(picked("Ranger 10", [{ ...RANGER, subSource: 5 }])), null);
});

test("saveAll stops at the first failure, the subclass goes before the text it came from", async () => {
  const saves = pickSaves({ classAndLevel: "Fighter (Battle Master) 5" }, [{ ...bare("Fighter", 5), sub: "Battle Master", subSource: "XPHB" }]);
  const sent = [];
  const store = (fails) => async (id) => (sent.push(id), id !== fails);
  assert.equal(await saveAll(saves, store("classAndLevel")), false);
  assert.deepEqual(sent.splice(0), ["subclass", "classAndLevel"]);
  assert.equal(await saveAll(saves, store()), true);
  assert.deepEqual(sent, ["subclass", "classAndLevel", "_classes"]);
});

test("2014 rules only when every known class is of 2014", async () => {
  const { isOld2014 } = await import("./classes.js");
  const old = { edition: "2014" };
  assert.equal(isOld2014([old]), true);
  assert.equal(isOld2014([old, { edition: "2024" }]), false);
  assert.equal(isOld2014([old, { edition: null }, "unknown", undefined]), true);
  for (const none of [[], [undefined], ["missing"], [{ edition: null }]]) assert.equal(isOld2014(none), false);
});
