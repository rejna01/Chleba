import { test } from "node:test";
import assert from "node:assert/strict";
import { saveCompared } from "../saveCompared.js";
import { addFeat, editFeat, readFeats, removeFeat } from "./featList.js";

const lucky = { id: "a", name: "Lucky", source: "PHB" };
const own = { id: "b", name: "Moje", note: "text" };
const stored = JSON.stringify([lucky, own]);

test("only readable entries show", () => {
  assert.deepEqual(readFeats(stored), [lucky, own]);
  for (const raw of [undefined, "", "{", "null", "{}", '"x"']) assert.deepEqual(readFeats(raw), [], raw);
  const odd = [null, 3, { id: "x" }, { id: 1, name: "N" }, { id: "y", name: " " }, { id: "c", name: "Odd", source: 5, level: 99, note: {} }, lucky, lucky];
  assert.deepEqual(readFeats(JSON.stringify(odd)), [{ id: "c", name: "Odd" }, lucky]);
});

test("adding, also again after an answer that never came", () => {
  const once = addFeat(lucky)("");
  assert.deepEqual(JSON.parse(once), [lucky]);
  assert.equal(addFeat(lucky)(once), once);
  assert.deepEqual(readFeats(addFeat(lucky)("{broken")), [lucky]);
});

test("editing one feat's level and note", () => {
  const changed = editFeat("a", { level: 4, note: "3x" })(stored);
  assert.deepEqual(JSON.parse(changed), [{ ...lucky, level: 4, note: "3x" }, own]);
  assert.deepEqual(JSON.parse(editFeat("a", { level: null })(changed))[0], { ...lucky, note: "3x" });
  assert.deepEqual(JSON.parse(editFeat("a", { note: "" })(changed))[0], { ...lucky, level: 4 });
  assert.equal(editFeat("gone", { note: "x" })(stored), stored);
  assert.equal(editFeat("a", { note: "x" })("{broken"), "{broken");
});

test("removing one keeps the others, also entries we can't read", () => {
  assert.deepEqual(JSON.parse(removeFeat("a")(JSON.stringify([{ later: 1 }, lucky, own]))), [{ later: 1 }, own]);
  assert.equal(removeFeat("gone")(stored), stored);
  assert.equal(removeFeat("a")(undefined), "");
});

// a server that compares, like PUT /api/fields does
function device(start) {
  const s = { stored: start };
  const fetchFn = async (_url, { body }) => {
    const { value, expected } = JSON.parse(body);
    if (s.stored !== expected) return { ok: false, status: 409, json: async () => ({ current: s.stored }) };
    s.stored = value;
    return { ok: true, status: 200 };
  };
  s.save = (change) => saveCompared({ char: "c", field: "_feats", raw: start, change, fetchFn });
  return s;
}

test("two devices each add a feat: both stay", async () => {
  const s = device("");
  await s.save(addFeat(lucky));
  await s.save(addFeat(own)); // this one never saw the first
  assert.deepEqual(JSON.parse(s.stored), [lucky, own]);
});

test("one edits a note while another removes a different feat", async () => {
  const s = device(stored);
  await s.save(removeFeat("b"));
  await s.save(editFeat("a", { note: "3x" }));
  assert.deepEqual(JSON.parse(s.stored), [{ ...lucky, note: "3x" }]);
});
