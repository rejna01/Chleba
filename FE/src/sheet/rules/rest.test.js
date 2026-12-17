import { test } from "node:test";
import assert from "node:assert/strict";
import { chosenLines, restDice, restPlan } from "./rest.js";

// invented classes
const table = (row) => Array.from({ length: 20 }, () => row);
const WARLOCK = { name: "Warlock", hd: 8, pact: Array.from({ length: 20 }, (_, i) => (i < 2 ? [1, 1] : [2, 2])), features: [] };
const BARD = { name: "Bard", hd: 8, caster: "full", slots: table([4, 2]), features: [{ name: "Arcane Recovery", level: 3 }, { name: "Late", level: 9 }] };
const plan = (kind, values, more = {}) => restPlan({ kind, values, picks: [], details: [], dice: null, old2014: false, ...more });
const of = (p, key) => p.lines.find((l) => l.key === key);
const brief = (l) => l && [l.before, l.after, l.ticked];
const hp = (kind, current, max, more) => brief(of(plan(kind, { currentHitPoints: current, currentHitPointsMaximum: max, ...more }), "currentHitPoints"));

test("long: HP go to the maximum, unclear ones are left to the player", () => {
  assert.deepEqual(hp("long", "39", "48"), ["39", "48", true]);
  assert.equal(hp("long", "48", "48"), undefined);
  assert.equal(hp("long", "60", "48"), undefined);
  assert.equal(hp("long", "", "30"), undefined); // empty = full
  assert.deepEqual(hp("long", "22", "32\n"), ["22", "32", true]);
  assert.deepEqual(hp("long", "68/36", "68/36"), ["68/36", "68/36", false]);
  assert.deepEqual(hp("long", "40", "38(40)"), ["40", "40", false]);
  assert.deepEqual(hp("long", "40", ""), ["40", "40", false]);
});

test("long: the modifier of the maximum", () => {
  const values = (current, mod) => ({ currentHitPoints: current, currentHitPointsMaximum: "48", _hpMaxMod: mod });
  const at = (current, mod, clearMod) => {
    const p = plan("long", values(current, mod), { clearMod });
    return [brief(of(p, "_hpMaxMod")), brief(of(p, "currentHitPoints"))];
  };
  assert.deepEqual(at("39", "5"), [["5", "", false], ["39", "53", true]]);
  assert.deepEqual(at("39", "5", true), [["5", "", true], ["39", "48", true]]);
  assert.deepEqual(at("53", "5", true), [["5", "", true], ["53", "48", true]]);
  assert.deepEqual(at("39", "-10"), [["-10", "", true], ["39", "48", true]]);
  assert.deepEqual(at("39", "-10", false), [["-10", "", false], undefined]);
  assert.equal(of(plan("long", values("39", "0")), "_hpMaxMod"), undefined);
  assert.equal(of(plan("short", values("39", "-10")), "_hpMaxMod"), undefined);
});

test("long: temporary HP end", () => {
  const temp = (text, kind = "long") => brief(of(plan(kind, { temporaryHitPoints: text }), "temporaryHitPoints"));
  for (const text of ["10", "-9", "+5,-31"]) assert.deepEqual(temp(text), [text, "", true]);
  for (const text of ["", "0", "---", "0/0"]) assert.equal(temp(text), undefined);
  assert.equal(temp("10", "short"), undefined);
});

test("short: HP from Hit Dice", () => {
  const values = { currentHitPoints: "39", currentHitPointsMaximum: "48", constitution: "14", hitDice: "9/9", classAndLevel: "Bard 9" };
  const spent = [{ die: 8, count: 2, roll: null }];
  const p = plan("short", values, { dice: "left", spent });
  assert.equal(p.gain, 14);
  assert.deepEqual([brief(of(p, "currentHitPoints")), brief(of(p, "hitDice"))], [["39", "48", true], ["9/9", "7/9", true]]);
  assert.deepEqual(plan("short", values, { dice: "left" }).lines, []);
  const unclear = plan("short", { ...values, currentHitPoints: "68/36" }, { dice: "left", spent });
  assert.deepEqual(brief(of(unclear, "currentHitPoints")), ["68/36", "68/36", false]);
  assert.match(of(unclear, "currentHitPoints").note, /\+14/);
  assert.equal(of(unclear, "hitDice").ticked, true);
  // the modifier counts in the maximum; nothing written in Hit Dice means all are left
  const more = plan("short", { ...values, hitDice: "", _hpMaxMod: "5" }, { spent });
  assert.deepEqual([brief(of(more, "currentHitPoints")), brief(of(more, "hitDice"))], [["39", "53", true], ["", "7/9", true]]);
  assert.equal(plan("short", { ...values, constitution: "4" }, { dice: "left", spent: [{ die: 8, count: 2, roll: 2 }], old2014: true }).gain, 0);
  assert.equal(plan("short", { ...values, constitution: "4" }, { dice: "left", spent: [{ die: 8, count: 2, roll: 2 }] }).gain, 2);
});

test("Hit Dice come back, all or half", () => {
  const dice = (text, level, more) => brief(of(plan("long", { hitDice: text, classAndLevel: `Bard ${level}` }, { dice: "left", ...more }), "hitDice"));
  assert.deepEqual(dice("3/9", 9, { half: true }), ["3/9", "7/9", true]);
  assert.deepEqual(dice("3/9", 9), ["3/9", "9/9", true]);
  assert.deepEqual(dice("0/1", 1, { half: true }), ["0/1", "1/1", true]);
  assert.deepEqual(dice("4/9", 9, { dice: "used" }), ["4/9", "0/9", true]);
  assert.equal(dice("9/9", 9), undefined);
  assert.equal(dice("", 9), undefined);
  assert.deepEqual(dice("1d10+2d8", 3), ["1d10+2d8", "1d10+2d8", false]);
  assert.deepEqual(dice("1d8", 9, { dice: null }), ["1d8", "9d8", false]); // only the kind of the die
  assert.deepEqual(dice("1d8", 9), ["1d8", "9d8", true]); // written by a rest: one is left
  const unclear = plan("short", { hitDice: "1d10+2d8", classAndLevel: "Bard 3" }, { spent: [{ die: 8, count: 1, roll: 4 }] });
  assert.deepEqual(brief(of(unclear, "hitDice")), ["1d10+2d8", "1d10+2d8", false]);
  const asked = plan("long", { hitDice: " 0/9", classAndLevel: "Bard 9" });
  assert.deepEqual([asked.ask, of(asked, "hitDice")], ["0/9", undefined]);
  assert.equal(plan("long", { hitDice: "9d10", classAndLevel: "Bard 9" }).ask, null);
});

test("which dice can be spent", () => {
  const values = { hitDice: "4/7", classAndLevel: "Warlock 4 / Bard 3", constitution: "13" };
  const picks = [{ name: "Warlock", level: 4 }, { name: "Bard", level: 3 }];
  const d = restDice({ values, picks, details: [WARLOCK, { ...BARD, hd: 6 }], dice: "left" });
  assert.deepEqual([d.left, d.total, d.kinds, d.con], [4, 7, [{ die: 8, count: 4 }, { die: 6, count: 3 }], 1]);
  assert.deepEqual([restDice({ values: {}, picks: [], details: [], dice: null }).left, restDice({ values: {}, picks: [], details: [], dice: null }).con], [null, null]);
});

test("spell slots: all on a long rest, only the pact ones on a short one", () => {
  const values = { spellLevel1Expended: "2", spellLevel2Expended: "1", spellLevel3Expended: "4/4", spellLevel4Expended: "0/SR\n0/LR", spellLevel5Expended: "0", spellLevel6Expended: "COMMON" };
  const slots = (kind, more) => plan(kind, values, more).lines.map((l) => [l.key.at(10), ...brief(l)]);
  assert.deepEqual(slots("long"), [["1", "2", "0", true], ["2", "1", "0", true], ["3", "4/4", "4/4", false], ["4", "0/SR\n0/LR", "0/SR\n0/LR", false]]);
  assert.deepEqual(slots("short", { picks: [{ name: "Warlock", level: 3 }], details: [WARLOCK] }), [["2", "1", "0", true]]);
  assert.deepEqual(slots("short", { picks: [{ name: "Bard", level: 3 }], details: [BARD] }), []);
});

test("resources by their rest", () => {
  const resources = [
    { id: "a", name: "A", max: 3, used: 2, rest: "short" }, { id: "b", name: "B", max: 3, used: 1, rest: "long" },
    { id: "c", name: "C", max: 3, used: 2, rest: "one-short" }, { id: "d", name: "D", max: 3, used: 1, rest: "none" },
    { id: "e", name: "E", max: 3, used: 1, rest: "short", hidden: true }, { id: "f", name: "F", max: Infinity, used: 0, rest: "short" },
    { id: "g", name: "G", max: null, used: 0, rest: "short" },
  ];
  const used = (kind) => plan(kind, {}, { resources }).lines.map((l) => l.used);
  assert.deepEqual(used("short"), [["a", 0], ["c", 1]]);
  assert.deepEqual(used("long"), [["a", 0], ["b", 0], ["c", 0]]);
  assert.deepEqual(brief(plan("short", {}, { resources }).lines[1]), ["1/3", "2/3", true]);
});

test("death saves, companions, reminders", () => {
  const saves = { deathSavesCheckboxSuccess1: "1.0", deathSavesCheckboxSuccess2: "0.0", deathSavesCheckboxFailure3: "1.0" };
  const cleared = { deathSavesCheckboxSuccess1: "0.0", deathSavesCheckboxFailure3: "0.0" };
  assert.deepEqual(of(plan("long", saves), "deathSaves").fields, cleared);
  assert.equal(of(plan("short", saves), "deathSaves"), undefined);
  const fallen = { ...saves, currentHitPoints: "0", currentHitPointsMaximum: "20", classAndLevel: "Bard 3" };
  const risen = plan("short", fallen, { spent: [{ die: 8, count: 1, roll: 5 }] });
  assert.deepEqual([risen.zero, of(risen, "deathSaves").fields], [true, cleared]);
  assert.equal(plan("long", { currentHitPointsMaximum: "20" }).zero, false);

  const companions = [{ id: "1", name: "Dog", hp: 20, tempHp: 5 }, { id: "2", name: "Cat", label: "Micka", hp: 0 }, { id: "3", name: "Owl" }, { id: "4", name: "Rat", tempHp: 2 }];
  assert.deepEqual(plan("long", {}, { companions }).lines.map((l) => [l.label, ...brief(l)]), [
    ["Dog", "20 +5 HP", "maximum", true], ["Micka", "0 HP", "maximum", false], ["Rat", "maximum +2 HP", "maximum", true],
  ]);
  assert.deepEqual(plan("short", {}, { companions }).lines, []);
  const bard = { picks: [{ name: "Bard", level: 3 }], details: [BARD] };
  assert.deepEqual([plan("short", {}, bard).reminders, plan("long", {}, bard).reminders], [["Arcane Recovery"], []]);
  assert.deepEqual(plan("short", {}, { picks: [{ name: "Bard", level: 3 }], details: ["missing"] }).reminders, []);
});

test("exhaustion, concentration, forms; conditions stay", () => {
  const list = '[{"n":"Poisoned"},{"n":"Exhaustion","l":3}]';
  const tired = plan("long", { _conditions: list, _exh: "3" });
  assert.deepEqual([brief(of(tired, "exhaustion")), of(tired, "exhaustion").fields], [["3", "2", true], { _conditions: '[{"n":"Poisoned"},{"n":"Exhaustion","l":2}]', _exh: "2" }]);
  assert.deepEqual(tired.stay, ["Poisoned"]);
  assert.deepEqual(of(plan("long", { _conditions: '[{"n":"Exhaustion","l":1}]', _exh: "1" }), "exhaustion").fields, { _conditions: "[]", _exh: "0" });
  assert.deepEqual([plan("long", {}).lines, plan("short", { _exh: "3" }).lines], [[], []]);

  const held = { _conc: '{"on":true,"spell":"Bless"}' };
  assert.deepEqual(brief(of(plan("long", held), "concentration")), ["Bless", "konec", true]);
  assert.equal(of(plan("short", held), "concentration").ticked, false);
  assert.deepEqual(of(plan("short", held), "concentration").fields, { _conc: '{"on":false,"spell":"Bless"}' });

  const shape = (kind, name) => ({ _wildShape: JSON.stringify({ known: [], form: { id: "x", kind, name, source: "X" } }) });
  const form = (rest, kind) => of(plan(rest, shape(kind, "Wolf")), "form").ticked;
  assert.deepEqual([form("long", "beast"), form("short", "beast"), form("long", "star"), form("short", "star")], [true, false, true, true]);
  assert.equal(of(plan("long", shape("beast", "Wolf")), "form").fields._wildShape, '{"known":[],"form":null}');
});

test("what isn't known is said", () => {
  // how many are left of "1d10+2d8" isn't; an empty field means all of them
  const left = (text) => restDice({ values: { hitDice: text, classAndLevel: "Bard 7" }, picks: [], details: [], dice: null }).left;
  assert.deepEqual([left("1d10+2d8"), left(""), left("5d8")], [null, 7, 5]);
  const p = plan("short", { currentHitPoints: "40", currentHitPointsMaximum: "38(40)", classAndLevel: "Bard 7" }, { spent: [{ die: 8, count: 1, roll: 5 }] });
  assert.deepEqual(brief(of(p, "currentHitPoints")), ["40", "45", true]);
  assert.match(of(p, "currentHitPoints").note, /maximum/i);
});

test("death saves end only when HP really rise", () => {
  const values = { currentHitPoints: "0", currentHitPointsMaximum: "20", classAndLevel: "Bard 5", deathSavesCheckboxFailure1: "1.0" };
  for (const p of [plan("short", values, { spent: [{ die: 8, count: 2, roll: 9 }] }), plan("long", values)]) {
    const saves = (part) => Boolean(chosenLines(p, { currentHitPoints: { before: "0", ...part } }).find((l) => l.key === "deathSaves"));
    assert.deepEqual([saves({}), saves({ ticked: false }), saves({ after: "0" }), saves({ after: "5" })], [true, false, false, true]);
  }
  const stands = plan("long", { ...values, currentHitPoints: "20" });
  assert.ok(chosenLines(stands, {}).some((l) => l.key === "deathSaves"));
});

test("a correction counts only for the value it was made on", () => {
  const p = plan("long", { currentHitPoints: "39", currentHitPointsMaximum: "48" });
  const line = (own) => brief(chosenLines(p, { currentHitPoints: own })[0]);
  assert.deepEqual(line({ before: "39", after: "45" }), ["39", "45", true]);
  assert.deepEqual(line({ before: "40", after: "45", ticked: false }), ["39", "48", true]);
});

test("spent dice that can't be counted are mentioned", () => {
  const p = plan("short", { currentHitPoints: "5", currentHitPointsMaximum: "40" }, { spent: [{ die: null, count: 2, roll: 9 }] });
  assert.deepEqual(brief(of(p, "hitDice")), ["", "", false]);
  assert.match(of(p, "hitDice").note, /level/);
});
