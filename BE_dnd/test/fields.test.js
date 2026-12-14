process.env.DB_FILE = ":memory:";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const db = require("../db/db");
const { createApp } = require("../app");
const { listen } = require("./helpers/server");

let app;
before(async () => {
  app = await listen(createApp());
});
after(async () => {
  db.prepare("DELETE FROM fields WHERE entity_id = 't1'").run();
  await app.close();
});

const put = (nameOfField, value) =>
  fetch(app.url + "/api/fields", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: "t1", nameOfField, value }),
  });

test("PUT accepts catalogue fields, list slots and _layout", async () => {
  assert.equal((await put("feats", "Alert")).status, 200);
  assert.equal((await put("weaponName5", "Dagger")).status, 200);
  assert.equal((await put("_layout", '{"active":"a","views":[]}')).status, 200);
});

test("PUT rejects hidden and unknown names and stores nothing", async () => {
  assert.equal((await put("_inventory", "[]")).status, 400);
  assert.equal((await put("nope", "x")).status, 400);
  const { n } = db
    .prepare(
      "SELECT count(*) AS n FROM fields WHERE entity_id='t1' AND field_name IN ('_inventory','nope')",
    )
    .get();
  assert.equal(n, 0);
});

test("GET values returns allowed fields and _layout, never hidden DM data", async () => {
  await put("feats", "Alert");
  await put("weaponName5", "Dagger");
  await put("_layout", '{"active":"a","views":[]}');
  const ins = db.prepare("INSERT OR REPLACE INTO fields (entity_id, field_name, value) VALUES (?, ?, ?)");
  ins.run("t1", "_inventory", "[]");
  ins.run("t1", "_dm", "{}");
  const res = await fetch(app.url + "/api/fields/t1/values");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.feats, "Alert");
  assert.equal(body.weaponName5, "Dagger");
  assert.equal(body._layout, '{"active":"a","views":[]}');
  assert.ok(!("_inventory" in body));
  assert.ok(!("_dm" in body));
});

test("GET values of an unknown character is empty", async () => {
  const res = await fetch(app.url + "/api/fields/nobody/values");
  assert.deepEqual(await res.json(), {});
});

test("the old GET keeps its shape", async () => {
  const body = await (await fetch(app.url + "/api/fields/t1")).json();
  assert.ok(body.viewBox);
  assert.equal(body.fields.length, 334);
});
