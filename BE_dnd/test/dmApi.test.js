process.env.DB_FILE = ":memory:";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const db = require("../db/db");
const { writeFields, getFieldsMap } = require("../adapter/characters");
const { createApp } = require("../app");
const { parnFields } = require("./fixtures");
const { stubFriend, listen, openEvents } = require("./helpers/server");

let friend, app, events;

before(async () => {
  writeFields(db, "parn", parnFields());
  writeFields(db, "dummy", { characterName: "Dummy" });
  friend = await stubFriend();
  process.env.FRIEND_API_URL = friend.url;
  app = await listen(createApp());
  events = await openEvents(app.url);
});

after(async () => {
  events.close();
  await app.close();
  await friend.close();
});

const get = (path) => fetch(app.url + path).then((r) => r.json());

test("col chars lists only journal characters", async () => {
  const list = await get("/api/col?p=chars");
  assert.deepEqual(
    list.map((x) => x.id),
    ["parn"],
  );
  assert.equal(JSON.parse(list[0].data.s).nm, "Parn");
});

test("DM_PARTY limits col chars to the party, in its order", async () => {
  writeFields(db, "Z33v14n", { characterName: "Zeevian" });
  writeFields(db, "keryth", { characterName: "Keryth" });
  process.env.DM_PARTY = " Z33v14n, keryth ,nobody,dummy ";
  const other = await listen(createApp());
  delete process.env.DM_PARTY;
  const list = await fetch(other.url + "/api/col?p=chars").then((r) => r.json());
  // a journal character outside the party still opens directly
  const parn = await fetch(other.url + "/api/doc?p=chars/parn").then((r) => r.json());
  await other.close();
  db.prepare("DELETE FROM fields WHERE entity_id IN ('Z33v14n', 'keryth')").run();
  assert.deepEqual(
    list.map((x) => x.id),
    ["Z33v14n", "keryth"],
  );
  assert.equal(JSON.parse(parn.data.s).nm, "Parn");
});

test("col chars works with friend server down", async () => {
  process.env.FRIEND_API_URL = "http://127.0.0.1:1";
  const other = await listen(createApp());
  process.env.FRIEND_API_URL = friend.url;
  const list = await fetch(other.url + "/api/col?p=chars").then((r) => r.json());
  await other.close();
  assert.deepEqual(
    list.map((x) => x.id),
    ["parn"],
  );
});

test("doc for a journal character is translated", async () => {
  const r = await get("/api/doc?p=chars/parn");
  assert.equal(r.exists, true);
  assert.equal(JSON.parse(r.data.s).nm, "Parn");
});

test("other docs and collections go to the friend's server", async () => {
  const doc = await get("/api/doc?p=chars/shade");
  assert.equal(doc.friend, true);
  assert.equal(doc.url, "/api/doc?p=chars/shade");
  const col = await get("/api/col?p=img");
  assert.equal(col.friend, true);
});

test("passes 2 MB body through", async () => {
  const body = JSON.stringify({ a: ["x".repeat(2 * 1024 * 1024)] });
  const res = await fetch(app.url + "/api/doc?p=img/shade", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body,
  });
  assert.equal(res.status, 200);
  const r = await res.json();
  assert.equal(r.method, "PUT");
  assert.equal(r.bodyLength, Buffer.byteLength(body));
});

test("unreachable friend server gives 502", async () => {
  process.env.FRIEND_API_URL = "http://127.0.0.1:1";
  const other = await listen(createApp());
  process.env.FRIEND_API_URL = friend.url;
  const res = await fetch(other.url + "/api/doc?p=chars/shade");
  await other.close();
  assert.equal(res.status, 502);
});

test("DM write saves fields and broadcasts changes with notices", async () => {
  const { data } = await get("/api/doc?p=chars/parn");
  const S = JSON.parse(data.s);
  const res = await fetch(app.url + "/api/doc?p=chars/parn", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ s: JSON.stringify({ ...S, hp: "60" }), sum: data.sum }),
  });
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(getFieldsMap(db, "parn").currentHitPoints, "60");
  const ev = await events.next((e) => e.source === "dm" && e.fields?.currentHitPoints === "60");
  assert.equal(ev.p, "chars/parn");
  assert.deepEqual(ev.fields, { currentHitPoints: "60" });
  assert.equal(ev.notices.length, 1);
  assert.equal(ev.notices[0].kind, "hp");
  assert.equal(typeof ev.notices[0].id, "number");
  assert.equal(typeof ev.notices[0].createdAt, "number");
});

test("journal characters cannot be deleted", async () => {
  const res = await fetch(app.url + "/api/doc?p=chars/parn", { method: "DELETE" });
  assert.equal(res.status, 405);
});

test("player field save is broadcast", async () => {
  const res = await fetch(app.url + "/api/fields", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: "parn", nameOfField: "currentHitPoints", value: "50" }),
  });
  assert.equal(res.status, 200);
  const ev = await events.next((e) => e.source === "player" && e.fields?.currentHitPoints === "50");
  assert.equal(ev.p, "chars/parn");
});

test("a chip the DM can't remove is sent back, and nothing is stored", async () => {
  writeFields(db, "parn", { _auras: '{"on":[{"id":"a","name":"Holy Light","range":"30 ft"}]}' });
  const { data } = await get("/api/doc?p=chars/parn");
  const before = getFieldsMap(db, "parn");
  const S = JSON.parse(data.s);
  const send = (cd) =>
    fetch(app.url + "/api/doc?p=chars/parn", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ s: JSON.stringify({ ...S, cd }), sum: data.sum }),
    });
  assert.equal((await send(S.cd.filter((c) => c.w !== "aura"))).status, 200);
  const ev = await events.next((e) => e.fields && !Object.keys(e.fields).length);
  assert.deepEqual([ev.p, ev.source, ev.notices], ["chars/parn", "player", undefined]);
  assert.deepEqual(getFieldsMap(db, "parn"), before);
});
