import { test } from "node:test";
import assert from "node:assert/strict";
import { lastLevelUp, levelUpChanges, undoPlan } from "./levelUps.js";
import { readFeats } from "./featList.js";

const line = (field, before, after, more = {}) => ({ field, before, after, ticked: true, ...more });
const FEAT = { id: "f1", name: "Tough", source: "X", level: 4 };
const START = { classAndLevel: "Ranger 3", _classes: "[3]", currentHitPointsMaximum: "30\n", currentHitPoints: "20", hitDice: "0/3" };
const LINES = [
  line("classAndLevel", "Ranger 3", "Ranger 4"),
  line("_classes", "[3]", "[4]", { hidden: true }),
  line("currentHitPointsMaximum", "30", "38"),
  line("currentHitPoints", "20", "28"),
  line("hitDice", "0/3", "0/4", { ticked: false }),
  line("_feats", "", JSON.stringify([FEAT]), { hidden: true }),
  line("_choices", "", '{"a":"Tough"}', { hidden: true, choice: ["a", "Tough"] }),
];
const store = (values, changes) => {
  for (const c of changes) assert.equal(c.expected, values[c.nameOfField] ?? "", c.nameOfField);
  return { ...values, ...Object.fromEntries(changes.map((c) => [c.nameOfField, c.value])) };
};
const up = (values, lines = LINES, at = "2026-12-16T10:00:00.000Z") =>
  store(values, levelUpChanges(values, lines, { at, title: "Ranger 3 → 4", feat: "f1" }));
const filled = (values) => Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ""));

test("a level up and back gives the same values", () => {
  const done = up(START);
  assert.equal(done.currentHitPointsMaximum, "38");
  assert.equal(done.hitDice, "0/3"); // not ticked
  const entry = lastLevelUp(done);
  assert.equal(entry.class, "Ranger 3 → 4");
  assert.deepEqual(Object.keys(entry.changes), ["classAndLevel", "_classes", "currentHitPointsMaximum", "currentHitPoints"]);
  assert.deepEqual([entry.feat, entry.note], ["f1", ["a", "Tough"]]);
  const plan = undoPlan(done);
  assert.deepEqual(plan.stays, []);
  assert.deepEqual(filled(store(done, plan.changes)), START);
  assert.equal(lastLevelUp(START), null);
  assert.equal(undoPlan(START), null);
});

test("what changed since stays, and is named", () => {
  const done = { ...up(START), currentHitPoints: "5" };
  const plan = undoPlan(done);
  assert.deepEqual(plan.stays, [{ field: "currentHitPoints", now: "5" }]);
  assert.ok(plan.back.some((b) => b.field === "currentHitPointsMaximum" && b.from === "38" && b.to === "30\n"));
  assert.ok(!plan.changes.some((c) => c.nameOfField === "currentHitPoints"));
  // only spaces or a new line added by the box isn't a change
  assert.deepEqual(undoPlan({ ...up(START), currentHitPoints: "28\n" }).stays, []);
});

test("the class text changed since: the picked classes stay with it", () => {
  const plan = undoPlan({ ...up(START), classAndLevel: "Ranger 5" });
  assert.deepEqual(plan.stays.map((s) => s.field), ["classAndLevel"]);
  assert.ok(!plan.changes.some((c) => c.nameOfField === "_classes" || c.nameOfField === "classAndLevel"));
});

test("feats and notes added since stay", () => {
  const done = up(START);
  const later = {
    ...done,
    _feats: JSON.stringify([...JSON.parse(done._feats), { id: "f2", name: "Alert" }]),
    _choices: '{"a":"Tough","b":"mine"}',
  };
  const back = store(later, undoPlan(later).changes);
  assert.deepEqual(readFeats(back._feats).map((f) => f.name), ["Alert"]);
  assert.deepEqual(JSON.parse(back._choices), { b: "mine" });
  const rewritten = undoPlan({ ...done, _choices: '{"a":"Tough, je super"}' });
  assert.ok(!rewritten.changes.some((c) => c.nameOfField === "_choices"));
  // a feat the player removed meanwhile is no problem
  assert.ok(!undoPlan({ ...done, _feats: "[]" }).changes.some((c) => c.nameOfField === "_feats"));
});

test("the last five are kept, and go back one after another", () => {
  let values = { currentHitPointsMaximum: "0" };
  for (let i = 1; i <= 6; i++) values = up(values, [line("currentHitPointsMaximum", String(i - 1), String(i))], `t${i}`);
  assert.equal(JSON.parse(values._levelUps).length, 5);
  for (let i = 5; i >= 1; i--) {
    values = store(values, undoPlan(values).changes);
    assert.equal(values.currentHitPointsMaximum, String(i));
  }
  assert.equal(undoPlan(values), null);
});

test("broken content counts as none, and the next level up works", () => {
  for (const raw of ["{", "5", '["x"]', '[{"at":"t"}]', '[{"at":"t","class":"A","changes":{"a":1}}]', null, undefined]) {
    assert.equal(lastLevelUp({ _levelUps: raw }), null, raw);
    if (raw !== null) assert.ok(lastLevelUp(up({ ...START, ...(raw && { _levelUps: raw }) })));
  }
});
