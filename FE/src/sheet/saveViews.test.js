import { test } from "node:test";
import assert from "node:assert/strict";
import { saveViews } from "./saveViews.js";
import { readViews, openDefault, pickView } from "./views.js";

const view = (id) => ({ id, name: id, look: "diary", base: "cards", pages: [], history: [] });
const RAW_A = JSON.stringify({ active: "a", views: [view("a")] });
const RAW_AB = JSON.stringify({ active: "b", views: [view("a"), view("b")] });

// answers like PUT /api/fields for _layout
function fakeServer(stored) {
  const server = {
    stored,
    requests: 0,
    fetch: async (url, opts) => {
      server.requests++;
      const body = JSON.parse(opts.body);
      assert.deepEqual([url, opts.method, body.id, body.nameOfField], ["/api/fields", "PUT", "Z", "_layout"]);
      if (server.stored !== body.expected && server.stored !== body.value)
        return { ok: false, status: 409, json: async () => ({ current: server.stored }) };
      server.stored = body.value;
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    },
  };
  return server;
}

test("saves on top of what another device stored", async () => {
  const server = fakeServer(RAW_AB);
  const r = await saveViews({ char: "Z", raw: RAW_A, update: (s) => openDefault(s, "phb2024"), fetchFn: server.fetch });
  assert.equal(r.ok, true);
  assert.deepEqual(readViews(server.stored).views.map((v) => v.id), ["a", "b", "phb2024"]);
  assert.equal(r.raw, server.stored);
  assert.equal(server.requests, 2);
});

test("a character without saved views", async () => {
  const server = fakeServer("");
  const r = await saveViews({ char: "Z", raw: undefined, update: (s) => openDefault(s, "cards"), fetchFn: server.fetch });
  assert.equal(r.ok, true);
  assert.equal(readViews(server.stored).active, "cards");
  assert.equal(server.requests, 1);
});

test("a choice that looks made already is checked with the server", async () => {
  // here view a is open, but another device has opened b meanwhile
  const server = fakeServer(RAW_AB);
  const r = await saveViews({ char: "Z", raw: RAW_A, update: (s) => pickView(s, "a"), fetchFn: server.fetch });
  assert.equal(r.ok, true);
  assert.equal(readViews(server.stored).active, "a");
  assert.equal(readViews(server.stored).views.length, 2);
  assert.equal(r.raw, server.stored);
});

test("no change stores nothing new", async () => {
  const server = fakeServer(RAW_A);
  const r = await saveViews({ char: "Z", raw: RAW_A, update: (s) => s, fetchFn: server.fetch });
  assert.deepEqual(r, { ok: true, raw: RAW_A });
  assert.equal(server.stored, RAW_A);
  assert.equal(server.requests, 1);
});

test("a server error or no connection is reported, not thrown", async () => {
  const update = (s) => openDefault(s, "cards");
  const broken = async () => ({ ok: false, status: 500, json: async () => ({}) });
  const offline = async () => {
    throw new Error("offline");
  };
  assert.deepEqual(await saveViews({ char: "Z", raw: RAW_A, update, fetchFn: broken }), { ok: false });
  assert.deepEqual(await saveViews({ char: "Z", raw: RAW_A, update, fetchFn: offline }), { ok: false });
});

test("gives up after 5 refusals", async () => {
  let requests = 0;
  const refuse = async () => {
    requests++;
    return { ok: false, status: 409, json: async () => ({ current: RAW_AB }) };
  };
  const r = await saveViews({ char: "Z", raw: RAW_A, update: (s) => openDefault(s, "cards"), fetchFn: refuse });
  assert.deepEqual(r, { ok: false });
  assert.equal(requests, 5);
});

test("a server that never answers is reported as a failure", { timeout: 2000 }, async () => {
  const hanging = (url, { signal }) =>
    new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason)));
  const alive = setTimeout(() => {}, 1500); // AbortSignal.timeout alone doesn't keep node running
  const r = await saveViews({ char: "Z", raw: RAW_A, update: (s) => openDefault(s, "cards"), fetchFn: hanging, timeout: 30 });
  clearTimeout(alive);
  assert.deepEqual(r, { ok: false });
});
