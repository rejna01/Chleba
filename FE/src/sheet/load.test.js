import { test } from "node:test";
import assert from "node:assert/strict";
import { loadValues } from "./load.js";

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
