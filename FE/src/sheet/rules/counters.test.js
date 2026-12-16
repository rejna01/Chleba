import { test } from "node:test";
import assert from "node:assert/strict";
import { saveCompared } from "../saveCompared.js";
import { addCounter, correct, editCounter, removeCounter, setUsed } from "./counters.js";

const json = JSON.parse;

test("using and getting back", () => {
  const one = setUsed("Ranger:Marks", 2)("");
  assert.deepEqual(json(one), { "Ranger:Marks": 2 });
  assert.equal(setUsed("Ranger:Marks", 2)(one), one);
  assert.deepEqual(json(setUsed("b", 1)(one)), { "Ranger:Marks": 2, b: 1 });
  assert.deepEqual(json(setUsed("Ranger:Marks", 0)(one)), {});
  assert.equal(setUsed("b", 0)(""), "");
  assert.equal(setUsed("b", 0)("{broken"), "{broken");
  assert.deepEqual(json(setUsed("b", 1)('{"odd":"x"}')), { odd: "x", b: 1 }); // not ours to delete
});

const wand = { id: "c", name: "Wand", max: 7, rest: "long" };

test("own counters", () => {
  const raw = addCounter(wand)("");
  assert.deepEqual(json(raw), [wand]);
  assert.equal(addCounter(wand)(raw), raw);
  assert.deepEqual(json(editCounter("c", { max: 3 })(raw)), [{ ...wand, max: 3 }]);
  assert.equal(editCounter("gone", { max: 3 })(raw), raw);
  assert.deepEqual(json(removeCounter("c")(raw)), []);
  assert.equal(removeCounter("gone")(raw), raw);
});

test("a correction is one entry for each resource; an empty one goes away", () => {
  const raw = correct("Ranger:Luck", { max: 3 })(JSON.stringify([wand]));
  assert.deepEqual(json(raw)[1], { id: "of:Ranger:Luck", of: "Ranger:Luck", max: 3 });
  const hidden = correct("Ranger:Luck", { max: 3, hidden: true })(raw);
  assert.equal(json(hidden).length, 2);
  assert.equal(json(hidden)[1].hidden, true);
  assert.deepEqual(json(correct("Ranger:Luck", {})(hidden)), [wand]);
  assert.equal(correct("Ranger:Luck", {})(""), "");
});

test("two devices: different resources both stay, the same one takes the last click", async () => {
  let stored = '{"a":1}';
  const fetchFn = async (_url, { body }) => {
    const { value, expected } = json(body);
    if (expected !== stored) return { ok: false, status: 409, json: async () => ({ current: stored }) };
    stored = value;
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const device = (change) => saveCompared({ char: "x", field: "_used", raw: '{"a":1}', change, fetchFn });
  await device(setUsed("b", 1));
  await device(setUsed("c", 2));
  await device(setUsed("a", 3));
  assert.deepEqual(json(stored), { a: 3, b: 1, c: 2 });
});
