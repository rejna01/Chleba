import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CONDITIONS, addCondition, concentrate, endConcentration, exhaustionEffects,
  readConcentration, readConditions, readExhaustion, removeCondition, setExhaustion,
} from "./conditions.js";

const P = { n: "Poisoned" };
const list = (...c) => ({ _conditions: JSON.stringify(c) });
const stored = (changes) => ({ ...changes, _conditions: JSON.parse(changes._conditions) });

test("the 15 conditions of the rules, Exhaustion apart", () => {
  assert.equal(CONDITIONS.length, 14);
  assert.ok(!CONDITIONS.includes("Exhaustion"));
});

test("reading", () => {
  const v = list(P, { n: "Exhaustion", l: 2 }, { n: "Slow", w: "Mace" }, null, { x: 1 }, "Prone");
  assert.deepEqual(readConditions(v), [P, { n: "Slow", w: "Mace" }]);
  assert.equal(readExhaustion(v), 2);
  for (const _conditions of [undefined, "", "{", "5", "null"]) assert.deepEqual(readConditions({ _conditions }), []);
});

test("adding and removing", () => {
  assert.deepEqual(stored(addCondition("Prone")(list(P))), { _conditions: [P, { n: "Prone" }] });
  assert.deepEqual(addCondition("poisoned ")(list(P)), {});
  assert.deepEqual(stored(addCondition(" prone")({})), { _conditions: [{ n: "Prone" }] });
  assert.deepEqual(stored(addCondition("Hexed")({ _conditions: "{" })), { _conditions: [{ n: "Hexed" }] });
  assert.deepEqual(addCondition("  ")({}), {});
  assert.deepEqual(stored(removeCondition("Poisoned")(list(P, { n: "Blinded", t: "x", z: 1 }))), { _conditions: [{ n: "Blinded", t: "x", z: 1 }] });
  assert.deepEqual(removeCondition("Slow")(list({ n: "Slow", w: "Mace" })), {}); // the weapon gives it
  assert.deepEqual(removeCondition("Prone")(list(P)), {});
});

test("exhaustion changes in both places", () => {
  const X = (l) => ({ n: "Exhaustion", l });
  assert.deepEqual(stored(setExhaustion(2)(list(P))), { _conditions: [P, X(2)], _exh: "2" });
  assert.deepEqual(stored(setExhaustion(0)({ ...list(P, X(2)), _exh: "2" })), { _conditions: [P], _exh: "0" });
  assert.deepEqual(stored(setExhaustion(3)({ ...list(X(2), P), _exh: "2" })), { _conditions: [X(3), P], _exh: "3" });
  assert.equal(readExhaustion({ _exh: "3" }), 3);
  assert.equal(readExhaustion({ ...list(X(1)), _exh: "3" }), 1);
  assert.equal(readExhaustion({ ...list({ n: "Exhaustion" }) }), 1);
  assert.equal(readExhaustion({ _exh: "9" }), 6);
  assert.equal(readExhaustion({}), 0);
  for (const bad of [7, -1, 1.5]) assert.deepEqual(setExhaustion(bad)({}), {});
  assert.deepEqual(setExhaustion(0)({}), {});
  assert.deepEqual(setExhaustion(2)({ ...list(X(2)), _exh: "2" }), {});
  assert.deepEqual(stored(addCondition("exhaustion")(list(P))), { _conditions: [P, X(1)], _exh: "1" });
  assert.deepEqual(addCondition("Exhaustion")({ ...list(X(2)), _exh: "2" }), {});
});

test("concentration", () => {
  const on = concentrate("Bless")({});
  assert.deepEqual(readConcentration(on), { on: true, spell: "Bless" });
  assert.deepEqual(concentrate("Bless")(on), {});
  assert.deepEqual(readConcentration(endConcentration()(on)), { on: false, spell: "Bless" });
  assert.deepEqual(endConcentration()({}), {});
  for (const _conc of [undefined, "", "{", "null", "[]"]) assert.deepEqual(readConcentration({ _conc }), { on: false, spell: "" });
});

test("what a level of exhaustion does", () => {
  assert.deepEqual(exhaustionEffects(2, false), ["−4 ke všem d20 testům", "−10 ft Speed"]);
  assert.equal(exhaustionEffects(3, true).length, 3);
  assert.deepEqual(exhaustionEffects(0, true), []);
  assert.deepEqual(exhaustionEffects(6, false), ["Smrt"]);
  const five = exhaustionEffects(5, true);
  assert.ok(five.includes("Speed 0") && !five.includes("Speed poloviční"));
});
