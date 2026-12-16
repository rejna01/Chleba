import { test } from "node:test";
import assert from "node:assert/strict";
import { saveCompared } from "./saveCompared.js";
import { withNotes } from "./rules/features.js";

// a server that compares, like PUT /api/fields does
function server(stored) {
  const s = { stored };
  s.fetchFn = async (_url, { body }) => {
    const { value, expected } = JSON.parse(body);
    if (s.stored !== expected) return { ok: false, status: 409, json: async () => ({ current: s.stored }) };
    s.stored = value;
    return { ok: true, status: 200 };
  };
  return s;
}

test("notes from two devices both stay", async () => {
  const s = server("");
  const note = (raw, notes) =>
    saveCompared({ char: "c", field: "_choices", raw, change: (t) => withNotes(t, notes), fetchFn: s.fetchFn });
  await note(undefined, { style: "Archery" });
  const r = await note(undefined, { foe: "Giant" }); // this device never saw the first one
  assert.deepEqual(r, { ok: true, raw: s.stored });
  assert.deepEqual(JSON.parse(s.stored), { style: "Archery", foe: "Giant" });
});

test("a refused or failed save says so", async () => {
  const save = (fetchFn) => saveCompared({ char: "c", field: "_choices", raw: "", change: () => "x", fetchFn });
  assert.deepEqual(await save(async () => ({ ok: false, status: 500 })), { ok: false });
  const { error } = console;
  console.error = () => {};
  assert.deepEqual(await save(async () => { throw new Error("offline"); }), { ok: false });
  console.error = error;
});
