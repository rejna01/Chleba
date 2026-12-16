import { test } from "node:test";
import assert from "node:assert/strict";
import { saveMany } from "./saveMany.js";

const changes = [{ nameOfField: "hitDice", expected: "", value: "1" }];
const save = (fetchFn) => saveMany({ char: "t1", changes, fetchFn });

test("sends the character and the changes", async () => {
  let sent;
  const result = await save(async (url, options) => {
    sent = [url, options.method, JSON.parse(options.body)];
    return { ok: true, status: 200 };
  });
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(sent, ["/api/fields/many", "PUT", { id: "t1", changes }]);
});

test("a conflict gives what is stored now; other failures nothing", async (t) => {
  t.mock.method(console, "error", () => {});
  const current = { hitDice: "5" };
  assert.deepEqual(await save(async () => ({ ok: false, status: 409, json: async () => ({ current }) })), { ok: false, current });
  assert.deepEqual(await save(async () => ({ ok: false, status: 500 })), { ok: false });
  assert.deepEqual(await save(async () => Promise.reject(new Error("offline"))), { ok: false });
  assert.deepEqual(await save(async () => ({ ok: false, status: 409, json: async () => Promise.reject(new Error("cut")) })), { ok: false });
});
