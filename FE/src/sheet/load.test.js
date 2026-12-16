import { test } from "node:test";
import assert from "node:assert/strict";
import { loadValues, mergeLoaded } from "./load.js";

const fakeFetch = (res) => async () => {
  if (res instanceof Error) throw res;
  return res;
};

test("loadValues returns the values of a good response", async () => {
  const r = await loadValues("Z", fakeFetch({ ok: true, json: async () => ({ a: "1" }) }));
  assert.deepEqual(r, { ok: true, values: { a: "1" } });
});

test("loadValues reports a failed response instead of an empty sheet", async () => {
  assert.deepEqual(await loadValues("Z", fakeFetch({ ok: false, status: 502, json: async () => ({}) })), { ok: false });
});

test("loadValues reports a network error", async () => {
  assert.deepEqual(await loadValues("Z", fakeFetch(new Error("offline"))), { ok: false });
});

test("a load that overlapped a save of the views keeps the saved ones", () => {
  const shown = { hp: "5", _layout: "new" };
  const loaded = { hp: "7", _layout: "old" };
  assert.deepEqual(mergeLoaded(shown, loaded, ["_layout"]), { hp: "7", _layout: "new" });
  assert.deepEqual(mergeLoaded(shown, loaded, []), loaded);
  assert.deepEqual(mergeLoaded(null, loaded, ["_layout"]), loaded);
  assert.deepEqual(mergeLoaded({ _choices: "a" }, loaded, ["_choices"]), { ...loaded, _choices: "a" });
});
