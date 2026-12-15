import { test } from "node:test";
import assert from "node:assert/strict";
import { splitClass, withClassSplit, classSaves } from "./classLevel.js";

test("splitClass reads the ways players write one class and its level", () => {
  for (const [text, cls, level] of [
    ["Ranger & 9", "Ranger", "9"],
    ["Rogue lv3", "Rogue", "3"],
    ["Monk (7)", "Monk", "7"],
    ["wizard, 17", "wizard", "17"],
    ["Artificer - artillerist, 9\n", "Artificer - artillerist", "9"],
    ["Lore Bard - 4", "Lore Bard", "4"],
    ["Hollow Warden Ranger 7", "Hollow Warden Ranger", "7"],
    ["Druid (Stars) 9", "Druid (Stars)", "9"],
    ["Level 5", "", "5"],
    ["10", "", "10"],
  ])
    assert.deepEqual(splitClass(text), { cls, level }, text);
});

test("splitClass leaves alone what isn't one class with a level at the end", () => {
  for (const text of ["", undefined, "Paladin", "Paladin 1/Warlock 2", "Barbarian 1 Thief 10 ", "Sorcerer (3) [Shadow RHW]"])
    assert.equal(splitClass(text), null, String(text));
});

test("withClassSplit shows class and level apart; other texts stay whole", () => {
  const shown = withClassSplit({ classAndLevel: "Ranger & 9", level: "4", race: "Elf" });
  assert.deepEqual(shown, { classAndLevel: "Ranger", level: "9", race: "Elf" });
  const multi = { classAndLevel: "Paladin 1/Warlock 2", level: "3" };
  assert.deepEqual(withClassSplit(multi), multi);
});

test("classSaves keeps both in the one text the old sheet and the DM Screen read", () => {
  const v = { classAndLevel: "Ranger & 9" };
  assert.deepEqual(classSaves(v, "level", "10"), { classAndLevel: "Ranger 10" });
  assert.deepEqual(classSaves(v, "classAndLevel", "Druid"), { classAndLevel: "Druid 9" });
  assert.deepEqual(classSaves(v, "classAndLevel", "Druid 3"), { classAndLevel: "Druid 3" });
  assert.deepEqual(classSaves(v, "level", ""), { classAndLevel: "Ranger" });
  assert.deepEqual(classSaves(v, "classAndLevel", ""), { classAndLevel: "9" });
  assert.deepEqual(classSaves({}, "level", "1"), { classAndLevel: "1" });
  assert.deepEqual(classSaves({ classAndLevel: "Bard", level: "2" }, "level", "3"), { classAndLevel: "Bard 3", level: "" });
});

test("classSaves never touches a multiclass text when the level changes", () => {
  const v = { classAndLevel: "Paladin 1/Warlock 2" };
  assert.deepEqual(classSaves(v, "level", "3"), { level: "3" });
  assert.deepEqual(classSaves({ classAndLevel: "Paladin 3" }, "classAndLevel", "Paladin 3 / Bard 1"), {
    classAndLevel: "Paladin 3 / Bard 1",
    level: "3",
  });
});

test("whatever is saved reads back as it was typed", () => {
  for (const [cls, level] of [["Ranger", "10"], ["", "3"], ["Bard", ""], ["Bard", "ten"], ["Fighter 5 / Wizard 2", "7"]]) {
    const saved = { ...classSaves({ classAndLevel: cls }, "level", level) };
    const shown = withClassSplit({ classAndLevel: cls, ...saved });
    assert.equal(shown.classAndLevel, cls);
    assert.equal(shown.level ?? "", level);
  }
});
