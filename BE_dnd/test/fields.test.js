process.env.DB_FILE = ":memory:";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const db = require("../db/db");
const { createApp } = require("../app");
const { hub } = require("../live/hub");
const { listen } = require("./helpers/server");

let app;
before(async () => {
  app = await listen(createApp());
});
after(async () => {
  db.prepare("DELETE FROM fields WHERE entity_id = 't1'").run();
  await app.close();
});

const put = (nameOfField, value, extra = {}) =>
  fetch(app.url + "/api/fields", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: "t1", nameOfField, value, ...extra }),
  });

test("PUT accepts catalogue fields, list slots and _layout", async () => {
  assert.equal((await put("feats", "Alert")).status, 200);
  assert.equal((await put("weaponName5", "Dagger")).status, 200);
  assert.equal((await put("_layout", '{"active":"a","views":[]}')).status, 200);
});

test("picked classes are stored and read back as the same text", async () => {
  const text = '[{"name":"Ranger","source":"XPHB","sub":null,"subSource":null,"level":10}]';
  assert.equal((await put("_classes", text)).status, 200);
  const body = await (await fetch(app.url + "/api/fields/t1/values")).json();
  assert.equal(body._classes, text);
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

const clearLayout = () => db.prepare("DELETE FROM fields WHERE entity_id = 't1' AND field_name = '_layout'").run();

test("_layout: a write based on an old value is refused and shows the stored one", async () => {
  clearLayout();
  assert.equal((await put("_layout", "A")).status, 200);
  assert.equal((await put("_layout", "B", { expected: "A" })).status, 200);
  const late = await put("_layout", "C", { expected: "A" });
  assert.equal(late.status, 409);
  assert.equal((await late.json()).current, "B");
  assert.equal((await put("_layout", "C")).status, 409); // an old open tab
  assert.equal((await put("_layout", "B", { expected: "A" })).status, 200); // a repeated request
  const { value } = db.prepare("SELECT value FROM fields WHERE entity_id='t1' AND field_name='_layout'").get();
  assert.equal(value, "B");
});

test("other fields are saved without a comparison", async () => {
  await put("feats", "Alert");
  assert.equal((await put("feats", "Lucky")).status, 200);
});

test("_layout may be large", async () => {
  clearLayout();
  assert.equal((await put("_layout", "x".repeat(6_000_000))).status, 200);
});

test("_layout is not broadcast", async (t) => {
  clearLayout();
  const sent = [];
  t.mock.method(hub, "broadcast", (e) => sent.push(e));
  await put("_layout", "A");
  await put("feats", "Alert");
  assert.deepEqual(sent.map((e) => Object.keys(e.fields)), [["feats"]]);
});

test("_layout: sending what is already stored only checks it", async () => {
  clearLayout();
  const rows = () => db.prepare("SELECT value FROM fields WHERE entity_id='t1' AND field_name='_layout'").all();
  assert.equal((await put("_layout", "", { expected: "" })).status, 200);
  assert.equal(rows().length, 0);
  await put("_layout", "B");
  assert.equal((await put("_layout", "A", { expected: "A" })).status, 409);
  assert.deepEqual(rows(), [{ value: "B" }]);
});

test("a note from another device isn't overwritten", async () => {
  assert.equal((await put("_choices", '{"a":"1"}', { expected: "" })).status, 200);
  const late = await put("_choices", '{"b":"2"}', { expected: "" });
  assert.equal(late.status, 409);
  assert.equal((await late.json()).current, '{"a":"1"}');
  assert.equal((await put("_choices", '{"a":"1","b":"2"}', { expected: '{"a":"1"}' })).status, 200);
});

test("a feat added on another device isn't overwritten", async () => {
  assert.equal((await put("_feats", "[1]", { expected: "" })).status, 200);
  const late = await put("_feats", "[2]", { expected: "" });
  assert.equal(late.status, 409);
  assert.equal((await late.json()).current, "[1]");
});

test("uses and counters changed on another device aren't overwritten", async () => {
  for (const field of ["_used", "_counters", "_companions", "_weapons", "_spells", "_wallets"]) {
    assert.equal((await put(field, "1", { expected: "" })).status, 200);
    const late = await put(field, "2", { expected: "" });
    assert.equal(late.status, 409, field);
    assert.equal((await late.json()).current, "1");
  }
});

test("a calculated value is stored only into an empty field", async () => {
  await put("spellLevel1Total", "\n");
  assert.equal((await put("spellLevel1Total", "4", { ifEmpty: true })).status, 200);
  assert.equal((await put("spellLevel1Total", "4", { ifEmpty: true })).status, 200);
  const late = await put("spellLevel1Total", "5", { ifEmpty: true });
  assert.equal(late.status, 409);
  assert.equal((await late.json()).current, "4");
  assert.equal((await put("spellLevel2Total", "3", { ifEmpty: true })).status, 200); // never stored
});

const putMany = (changes, id = "t1") =>
  fetch(app.url + "/api/fields/many", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, changes }),
  });
const change = (nameOfField, expected, value) => ({ nameOfField, expected, value });
const stored = (name) => db.prepare("SELECT value FROM fields WHERE entity_id='t1' AND field_name=?").get(name)?.value;
const start = async () => {
  db.prepare("DELETE FROM fields WHERE entity_id='t1'").run();
  await put("currentHitPointsMaximum", "74");
  await put("currentHitPoints", "57");
};

test("many: stores all, one never stored counts as empty", async () => {
  await start();
  const res = await putMany([change("currentHitPointsMaximum", "74", "81"), change("hitDice", "", "11/11")]);
  assert.equal(res.status, 200);
  assert.deepEqual([stored("currentHitPointsMaximum"), stored("hitDice")].map(String), ["81", "11/11"]);
});

test("many: one changed meanwhile refuses all, and says which", async () => {
  await start();
  const res = await putMany([change("currentHitPointsMaximum", "74", "81"), change("currentHitPoints", "60", "67")]);
  assert.equal(res.status, 409);
  assert.deepEqual((await res.json()).current, { currentHitPoints: "57" });
  assert.equal(String(stored("currentHitPointsMaximum")), "74");
});

test("many: the same request again is fine", async () => {
  await start();
  const changes = [change("currentHitPointsMaximum", "74", "81"), change("_levelUps", "", "[1]")];
  assert.equal((await putMany(changes)).status, 200);
  assert.equal((await putMany(changes)).status, 200);
});

test("many: a number stored by the old sheet equals its text", async () => {
  await start();
  db.prepare("UPDATE fields SET value = 74 WHERE entity_id='t1' AND field_name='currentHitPointsMaximum'").run();
  assert.equal((await putMany([change("currentHitPointsMaximum", "74", "81")])).status, 200);
});

test("many: a wrong request stores nothing", async () => {
  await start();
  const good = change("currentHitPointsMaximum", "74", "81");
  for (const bad of [
    [good, change("_inventory", "", "x")],
    [good, change("_dm", "", "x")],
    [good, change("nonsense", "", "x")],
    [good, { nameOfField: "hitDice", value: "1" }],
    [good, change("hitDice", "", 5)],
    [good, good],
    [good, null],
    [],
    "x",
    Array.from({ length: 101 }, (_, i) => change(`weaponName${i + 1}`, "", "x")),
  ])
    assert.equal((await putMany(bad)).status, 400);
  assert.equal((await putMany([good], "")).status, 400);
  assert.equal(String(stored("currentHitPointsMaximum")), "74");
});

test("many: one message with everything, none when refused", async (t) => {
  await start();
  const sent = [];
  t.mock.method(hub, "broadcast", (e) => sent.push(e));
  await putMany([change("currentHitPointsMaximum", "74", "81"), change("currentHitPoints", "57", "64")]);
  await putMany([change("currentHitPointsMaximum", "74", "90")]);
  assert.deepEqual(sent, [
    { p: "chars/t1", source: "player", fields: { currentHitPointsMaximum: "81", currentHitPoints: "64" } },
  ]);
});

test("_levelUps is saved only over the text it was based on", async () => {
  await start();
  assert.equal((await put("_levelUps", "[1]", { expected: "" })).status, 200);
  assert.equal((await put("_levelUps", "[2]")).status, 409);
});

test("many: a refusal also names what another device already stored the same", async () => {
  await start();
  await putMany([change("classAndLevel", "", "Ranger 5"), change("currentHitPointsMaximum", "74", "86")]);
  const res = await putMany([change("classAndLevel", "", "Ranger 5"), change("currentHitPointsMaximum", "74", "81")]);
  assert.equal(res.status, 409);
  assert.deepEqual((await res.json()).current, { classAndLevel: "Ranger 5", currentHitPointsMaximum: "86" });
  db.prepare("DELETE FROM fields WHERE entity_id='t1' AND field_name='classAndLevel'").run();
});

test("conditions and the rest of the state are read and compared like other lists", async () => {
  for (const field of ["_conditions", "_exh", "_conc", "_cheatSheet", "_wildShape", "_rest", "_auras"]) {
    assert.equal((await put(field, "1")).status, 200, field);
    const res = await put(field, "2", { expected: "" });
    assert.equal(res.status, 409, field);
    assert.equal((await res.json()).current, "1");
  }
  assert.equal((await put("_hpMaxMod", "5")).status, 200);
  const body = await (await fetch(app.url + "/api/fields/t1/values")).json();
  assert.deepEqual([body._conditions, body._exh, body._hpMaxMod], ["1", "1", "5"]);
});

test("many: the first sending of a change doesn't take the same text from elsewhere for its own", async () => {
  await start();
  const changes = [change("currentHitPoints", "60", "57")];
  const send = (more) =>
    fetch(app.url + "/api/fields/many", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "t1", changes, ...more }),
    });
  const res = await send({ first: true });
  assert.equal(res.status, 409);
  assert.deepEqual((await res.json()).current, { currentHitPoints: "57" });
  assert.equal((await send()).status, 200);
});

test("a request sent again counts as stored only when all of it is", async () => {
  await start();
  await putMany([change("sp", "", "10"), change("_wallets", "", "a")]);
  await put("sp", "15"); // another device, the same amount by chance
  const again = await putMany([change("sp", "10", "15"), change("_wallets", "a", "b")]);
  assert.equal(again.status, 409);
  assert.deepEqual([(await again.json()).current, stored("_wallets")], [{ sp: "15" }, "a"]);
  assert.equal((await putMany([change("sp", "15", "20"), change("_wallets", "a", "b")])).status, 200);
  assert.equal((await putMany([change("sp", "15", "20"), change("_wallets", "a", "b")])).status, 200); // really the same one
  assert.deepEqual([stored("sp"), stored("_wallets")], ["20", "b"]);
});
