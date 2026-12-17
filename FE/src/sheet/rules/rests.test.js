import { test } from "node:test";
import assert from "node:assert/strict";
import { changedLabels, readRest, rememberDice, restChange, restDone, undoRest } from "./rests.js";

const line = (more) => ({ ticked: true, ...more });
const VALUES = {
  currentHitPoints: "32\n", hitDice: "     5/7", temporaryHitPoints: "4", equipment: "Rope",
  _used: '{"A":2,"B":1,"C":1,"unknown":3}',
  _companions: '[{"id":"1","name":"Dog","hp":3,"label":"Rex"},{"id":"2","name":"Cat","tempHp":2},{"id":"3","name":"Owl","hp":1}]',
  _conditions: '[{"n":"Exhaustion","l":2}]', _exh: "2",
  _wildShape: '{"known":[],"form":{"name":"Wolf"}}',
};
const LINES = [
  line({ field: "currentHitPoints", after: "48" }),
  line({ field: "hitDice", after: "7/7" }),
  line({ field: "temporaryHitPoints", after: "", ticked: false }),
  line({ field: "spellLevel1Expended", after: "" }),
  line({ used: ["A", 0] }), line({ used: ["B", 0] }), line({ used: ["C", 0], ticked: false }),
  line({ companion: "1" }), line({ companion: "2" }),
  line({ fields: { _conditions: '[{"n":"Exhaustion","l":1}]', _exh: "1" } }),
  line({ fields: { _wildShape: '{"known":[],"form":null}' } }),
];
const REST = { at: "2026-12-17T10:00:00.000Z", kind: "long", dice: "left" };
const rest = (values = VALUES) => restChange(VALUES, LINES, REST)(values);
const rested = { ...VALUES, ...rest() };

test("a rest stores the ticked lines and how to take them back", () => {
  const next = rest();
  assert.deepEqual(Object.keys(next).sort(), ["_companions", "_conditions", "_exh", "_rest", "_used", "_wildShape", "currentHitPoints", "hitDice"]);
  assert.deepEqual(JSON.parse(next._used), { C: 1, unknown: 3 });
  assert.deepEqual(JSON.parse(next._companions), [{ id: "1", name: "Dog", label: "Rex" }, { id: "2", name: "Cat" }, { id: "3", name: "Owl", hp: 1 }]);
  const { dice, last } = readRest(next);
  assert.deepEqual([dice, last.at, last.kind, last.changes.currentHitPoints, last.changes.hitDice], ["left", REST.at, "long", ["32\n", "48"], ["     5/7", "7/7"]]);
  assert.ok(!("_rest" in last.changes));
});

test("it counts once, and only on what the player saw", () => {
  assert.equal(restDone(VALUES, REST.at), false);
  assert.equal(restDone(rested, REST.at), true);
  assert.deepEqual(rest(rested), {}); // sent again after a lost answer
  const hurt = { ...VALUES, currentHitPoints: "20" };
  assert.deepEqual([rest(hurt), changedLabels(VALUES, hurt, LINES)], [{}, ["HP"]]);
  const other = { ...VALUES, temporaryHitPoints: "9", equipment: "Rope, lamp" }; // nothing this rest touches
  assert.equal(rest(other).currentHitPoints, "48");
  assert.equal(readRest(rest({ ...VALUES, _rest: "{broken" })).last.at, REST.at);
});

test("undo returns everything that wasn't changed since", () => {
  const all = undoRest(rested);
  assert.deepEqual(all.stays, []);
  const back = { ...rested, ...all.change(rested) };
  assert.deepEqual(back, { ...VALUES, _rest: '{"dice":"left"}' });
  assert.equal(undoRest(back), null);
  assert.deepEqual(all.change(back), {}); // sent again

  const stays = (changed) => undoRest({ ...rested, ...changed }).stays.map((s) => s.field);
  assert.deepEqual(stays({ currentHitPoints: "40" }), ["currentHitPoints"]);
  assert.deepEqual(stays({ _used: '{"A":1,"unknown":3}' }), ["_used"]);
  assert.deepEqual(stays({ _conditions: '[{"n":"Exhaustion","l":1},{"n":"Prone"}]' }), ["_conditions", "_exh"]);
  assert.deepEqual(all.change({ ...rested, currentHitPoints: "40" }), {}); // not what was shown
});

test("a rest that can't be read is none", () => {
  for (const raw of [undefined, "", "5", "[]", '{"last":{}}', '{"last":{"at":"x","kind":"long","changes":{"a":[1,2]}}}'])
    assert.deepEqual(readRest({ _rest: raw }), { dice: null, last: null });
  assert.equal(undoRest({}), null);
});

test("HP, death saves and the modifier return together or not at all", () => {
  const before = { currentHitPoints: "0", deathSavesCheckboxFailure1: "1.0", deathSavesCheckboxFailure2: "1.0", _hpMaxMod: "-10", hitDice: "5/5" };
  const lines = [
    line({ field: "currentHitPoints", after: "10" }), line({ field: "_hpMaxMod", after: "" }), line({ field: "hitDice", after: "3/5" }),
    line({ fields: { deathSavesCheckboxFailure1: "0.0", deathSavesCheckboxFailure2: "0.0" } }),
  ];
  const after = { ...before, ...restChange(before, lines, REST)(before) };
  const back = (changed) => undoRest({ ...after, ...changed }).back.map((b) => b.field);
  assert.equal(back({}).length, 5);
  assert.deepEqual(back({ currentHitPoints: "7" }), ["hitDice"]);
  assert.deepEqual(back({ deathSavesCheckboxFailure1: "1.0" }), ["hitDice"]);
});

test("what Hit Dice mean is remembered without a rest", () => {
  assert.deepEqual(rememberDice("left")({}), { _rest: '{"dice":"left"}' });
  const now = rememberDice("used")(rested);
  assert.deepEqual([readRest(now).dice, readRest(now).last.at], ["used", REST.at]);
  assert.deepEqual(rememberDice("left")(rested), {});
});
