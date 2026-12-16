import { test } from "node:test";
import assert from "node:assert/strict";
import { choicesAt, levelUpPlan, nextPicks } from "./levelUp.js";
import { readClassText } from "./classes.js";

const levels = (f) => Array.from({ length: 20 }, (_, i) => f(i + 1));
const f = (name, level, more = {}) => ({ name, level, source: "X", entries: ["Text."], ...more });
const RANGER = {
  name: "Ranger", source: "X", edition: "2024", hd: 10, caster: "1/2", subclassLevel: 3,
  slots: levels((l) => (l < 2 ? [0, 0] : l < 5 ? [l, 0] : [4, l - 3])),
  resources: [{ name: "Marks", max: { levels: levels((l) => (l < 5 ? 2 : 3)) }, rest: "long" }],
  features: [f("Track", 1), f("Ability Score Improvement", 4), f("Extra Attack", 5), f("Other Book", 5, { source: "Y", extra: true }), f("Epic Boon", 19)],
};
const SCOUT = { name: "Scout", source: "X", features: [f("Ambush", 3), f("Speed", 7)] };
const WARLOCK = {
  name: "Warlock", source: "X", edition: "2024", hd: 8, pact: levels((l) => [l < 2 ? 1 : 2, l < 3 ? 1 : 2]), subclassLevel: 3, resources: [],
  features: [f("Pact", 1)],
};
const ALL = { Ranger: RANGER, Warlock: WARLOCK, Paladin: { ...RANGER, name: "Paladin" } };
const INDEX = {
  books: [{ code: "X", name: "X" }, { code: "Y", name: "Y" }], feats: [],
  classes: Object.values(ALL).map((c) => ({ name: c.name, source: "X", edition: "2024", subclasses: [{ name: "Scout", short: "Scout", source: "X" }] })),
};
const pick = (name, level, sub = null) => ({ name, source: "X", sub, subSource: sub && "X", level });
const detail = (p) => (ALL[p.name] ? { ...ALL[p.name], subclass: p.sub ? SCOUT : null } : "unknown");
const CON = { constitution: "14", constitutionBonus: "2" };

function plan(picks, values = {}, choice = {}, feats = []) {
  const all = {
    ...CON,
    _classes: JSON.stringify(picks),
    classAndLevel: picks.map((p) => `${p.name} ${p.level}`).join(" / "),
    _books: '["X"]',
    ...values,
  };
  const next = nextPicks(picks, { at: 0, ...choice });
  const result = levelUpPlan({
    values: all, index: INDEX, picks, details: picks.map(detail), next, nextDetails: next.map(detail), choice: { at: 0, ...choice }, feats,
  });
  for (const l of result.lines) {
    assert.notEqual(l.field, "equipment");
    if (!l.hidden) assert.ok(!/undefined|NaN|null/.test(`${l.label}${l.before}${l.after}${l.note ?? ""}`), JSON.stringify(l));
    if (l.ticked) assert.notEqual(l.after, l.before, l.field);
    if (!l.hidden) assert.ok(l.label, l.field);
  }
  return { ...result, line: (field) => result.lines.find((l) => l.field === field) };
}
const brief = (l) => l && [l.before, l.after, l.ticked];

test("one class goes up: class, HP, Hit Dice", () => {
  const p = plan([pick("Ranger", 4, "Scout")], {
    currentHitPointsMaximum: "32\n", currentHitPoints: "20", hitDice: "4/4", totalHitDice: "1d10", subclass: "Scout",
  });
  assert.deepEqual(brief(p.line("classAndLevel")), ["Ranger 4", "Ranger 5", true]);
  assert.equal(p.line("classAndLevel").locked, true);
  assert.equal(JSON.parse(p.line("_classes").after)[0].level, 5);
  assert.deepEqual(brief(p.line("currentHitPointsMaximum")), ["32", "40", true]);
  assert.equal(p.line("currentHitPointsMaximum").note, "6 + 2 Con");
  assert.deepEqual(brief(p.line("currentHitPoints")), ["20", "28", true]);
  assert.deepEqual(brief(p.line("hitDice")), ["4/4", "5/5", true]);
  assert.equal(p.line("totalHitDice"), undefined);
  assert.deepEqual(p.features.map((x) => x.name), ["Extra Attack"]); // not the one of an unticked book
});

test("a roll, and HP that can't be read or are empty", () => {
  const hp = (max, current, choice) => {
    const p = plan([pick("Ranger", 4)], { currentHitPointsMaximum: max, currentHitPoints: current }, choice);
    return [brief(p.line("currentHitPointsMaximum")), brief(p.line("currentHitPoints"))];
  };
  assert.deepEqual(hp("30", "30", { roll: 1 }), [["30", "33", true], ["30", "33", true]]);
  assert.deepEqual(hp("38(40)", "40"), [["38(40)", "38(40)", false], ["40", "48", false]]);
  assert.deepEqual(hp("68/36", "68/36"), [["68/36", "68/36", false], ["68/36", "68/36", false]]);
  assert.deepEqual(hp("", ""), [["", "", false], undefined]);
  const noCon = plan([pick("Ranger", 4)], { constitution: "", currentHitPointsMaximum: "30", currentHitPoints: "30" });
  assert.deepEqual(brief(noCon.line("currentHitPointsMaximum")), ["30", "30", false]);
  assert.match(noCon.line("currentHitPointsMaximum").note, /Constitution/);
});

test("proficiency changes what was calculated with it, and nothing else", () => {
  const values = {
    proeficiencyBonus: "+2", strength: "16", savingThrowStrength: "5", strengthCheckbox: "1.0", athletics: "+5", athleticsCheckbox: "1.0",
    dexterity: "14", stealth: "+9", stealthCheckbox: "1.0", acrobaticsCheckbox: "1.0",
    spellcastingAbility: "Wis", wisdom: "16", spellSaveDC: "13", spellAttackBonus: "+5", perceptionCheckbox: "1.0", perception: "5", passiveWisdom: "15",
  };
  const p = plan([pick("Ranger", 4)], values);
  assert.deepEqual(brief(p.line("proeficiencyBonus")), ["+2", "+3", true]);
  assert.deepEqual(brief(p.line("savingThrowStrength")), ["5", "6", true]);
  assert.deepEqual(brief(p.line("athletics")), ["+5", "+6", true]);
  assert.deepEqual(brief(p.line("spellSaveDC")), ["13", "14", true]);
  assert.deepEqual(brief(p.line("spellAttackBonus")), ["+5", "+6", true]);
  assert.deepEqual(brief(p.line("passiveWisdom")), ["15", "16", true]);
  assert.deepEqual(p.kept, ["Stealth"]);
  assert.equal(p.line("acrobatics"), undefined);
  assert.equal(plan([pick("Ranger", 5)], values).line("proeficiencyBonus"), undefined);
  // not ticked: nothing that depends on it changes either
  const without = plan([pick("Ranger", 4)], values, { proficiency: false });
  assert.equal(without.line("athletics"), undefined);
  assert.equal(without.line("proeficiencyBonus").ticked, false);
  // not what the rules say now: offered, not ticked
  assert.deepEqual(brief(plan([pick("Ranger", 4)], { proeficiencyBonus: "4" }).line("proeficiencyBonus")), ["4", "3", false]);
  assert.equal(plan([pick("Ranger", 4)], {}).line("proeficiencyBonus"), undefined);
});

test("slots: written ones are lines, empty ones show by themselves", () => {
  const p = plan([pick("Ranger", 3, "Scout")], { spellLevel1Total: "3/3" });
  assert.deepEqual(brief(p.line("spellLevel1Total")), ["3/3", "4/4", true]);
  assert.deepEqual(brief(plan([pick("Ranger", 3)], { spellLevel1Total: "2/SR" }).line("spellLevel1Total")), ["2/SR", "2/SR", false]);
  assert.equal(plan([pick("Ranger", 3)], { spellLevel1Total: "4" }).line("spellLevel1Total"), undefined); // already right
  const empty = plan([pick("Ranger", 3)]);
  assert.equal(empty.line("spellLevel1Total"), undefined);
  assert.ok(empty.shown.includes("Sloty level 1: 3 → 4"));
  const pact = plan([pick("Warlock", 2)], { spellLevel1Total: "2", spellLevel2Total: "" });
  assert.deepEqual(brief(pact.line("spellLevel1Total")), ["2", "0", true]);
  assert.ok(pact.shown.includes("Sloty level 2: 0 → 2"));
});

test("resources that change are only listed", () => {
  assert.ok(plan([pick("Ranger", 4)]).shown.includes("Marks: 2 → 3"));
  const fixed = plan([pick("Ranger", 4)], { _counters: '[{"id":"of:Ranger:Marks","of":"Ranger:Marks","max":6}]' });
  assert.ok(!fixed.shown.some((s) => s.startsWith("Marks")));
});

test("a subclass picked now, or later", () => {
  const p = plan([pick("Ranger", 2)], {}, { sub: "Scout", subSource: "X" });
  assert.deepEqual(brief(p.line("subclass")), ["", "Scout", true]);
  assert.equal(JSON.parse(p.line("_classes").after)[0].sub, "Scout");
  assert.deepEqual(p.features.map((x) => x.name), ["Ambush"]);
  const later = plan([pick("Ranger", 2)]);
  assert.equal(later.line("subclass"), undefined);
  // picked after its level: the missed features are new too
  assert.deepEqual(plan([pick("Ranger", 4)], {}, { sub: "Scout", subSource: "X" }).features.map((x) => x.name), ["Ambush", "Extra Attack"]);
});

test("another class", () => {
  const p = plan([pick("Paladin", 5)], { hitDice: "5d10", currentHitPointsMaximum: "40" }, { at: 1, newClass: { name: "Warlock", source: "X" } });
  assert.equal(p.line("classAndLevel").after, "Paladin 5 / Warlock 1");
  assert.deepEqual(readClassText(p.line("classAndLevel").after).map((c) => c.level), [5, 1]);
  assert.equal(p.line("hitDice").after, "5d10+1d8");
  assert.equal(p.line("currentHitPointsMaximum").after, "47");
  assert.ok(p.shown.some((s) => s.startsWith("Pact Magic (Level 1): nově 1")));
});

test("a class that isn't in the data", () => {
  const p = plan([pick("Blood Hunter", 4)], { hitDice: "4d10", currentHitPointsMaximum: "40", proeficiencyBonus: "+2" });
  assert.equal(p.line("classAndLevel").after, "Blood Hunter 5");
  assert.equal(p.line("hitDice").after, "5d10");
  assert.equal(p.line("proeficiencyBonus").after, "+3");
  assert.deepEqual(brief(p.line("currentHitPointsMaximum")), ["40", "40", false]);
});

test("higher scores", () => {
  const values = { currentHitPointsMaximum: "30", savingThrowConstitution: "2" };
  const p = plan([pick("Ranger", 3, "Scout")], values, { scores: { con: 2 } });
  assert.deepEqual(brief(p.line("constitution")), ["14", "16", true]);
  assert.deepEqual(brief(p.line("constitutionBonus")), ["2", "3", true]);
  assert.deepEqual(brief(p.line("savingThrowConstitution")), ["2", "3", true]);
  assert.deepEqual(brief(p.line("currentHitPointsMaximum")), ["30", "42", true]); // 6 + 3 + 3 for the levels before
  assert.match(p.line("currentHitPointsMaximum").note, /za vyšší Con/);
  assert.deepEqual(JSON.parse(p.line("_choices").after), { "Ranger:4:Ability Score Improvement": "Constitution +2" });
  assert.equal(plan([pick("Ranger", 3)], { constitution: "19" }, { scores: { con: 2 } }).line("constitution").after, "20");
  assert.equal(plan([pick("Ranger", 3)], { constitution: "20" }, { scores: { con: 2 } }).line("constitution"), undefined);
  assert.equal(plan([pick("Ranger", 3)], { constitution: "+5" }, { scores: { con: 2 } }).line("constitution"), undefined);
  const two = plan([pick("Ranger", 3)], { strength: "13" }, { scores: { str: 1, con: 1 } });
  assert.deepEqual([two.line("strength").after, two.line("constitution").after], ["14", "15"]);
});

test("a feat, with the ability it raises", () => {
  const feat = { id: "a", name: "Durable", source: "X", ability: "con", amount: 1, max: 20 };
  const p = plan([pick("Ranger", 3), pick("Warlock", 1)], { _feats: '[{"id":"z","name":"Lucky"}]', constitution: "15" }, { feat });
  assert.deepEqual(JSON.parse(p.line("_feats").after), [{ id: "z", name: "Lucky" }, { id: "a", name: "Durable", source: "X", level: 5 }]);
  assert.equal(p.line("constitution").after, "16");
  assert.deepEqual(Object.values(JSON.parse(p.line("_choices").after)), ["Durable (Constitution +1)"]);
  const tough = plan([pick("Ranger", 3)], { currentHitPointsMaximum: "30" }, { feat: { id: "t", name: "Tough", source: "X" } });
  assert.equal(tough.line("currentHitPointsMaximum").after, "46"); // 6 + 2 + 2 for each of 4 levels
  // the player's own note about the choice stays
  const noted = plan([pick("Ranger", 3)], { _choices: '{"Ranger:4:Ability Score Improvement":"moje"}' }, { feat });
  assert.equal(noted.line("_choices"), undefined);
});

test("what there is to choose", () => {
  const at = (level, p = {}) => choicesAt(detail(pick("Ranger", level)), { ...pick("Ranger", level), ...p });
  assert.deepEqual(at(2), { subclass: false, increase: null, boon: false });
  assert.deepEqual(at(4), { subclass: true, increase: "Ranger:4:Ability Score Improvement", boon: false });
  assert.deepEqual(at(19, { sub: "Scout" }), { subclass: false, increase: "Ranger:19:Epic Boon", boon: true });
  assert.deepEqual(choicesAt("unknown", pick("Ranger", 4)), { subclass: false, increase: null, boon: false });
});

test("a level written on its own is shown before it goes away", () => {
  const { lines } = plan([pick("Paladin", 5), pick("Warlock", 1)], { level: "6" });
  const l = lines.find((x) => x.field === "level");
  assert.deepEqual([l.before, l.after, Boolean(l.hidden), l.locked], ["6", "", false, true]);
});
