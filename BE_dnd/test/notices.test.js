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

async function dmWrite(change) {
  const { data } = await get("/api/doc?p=chars/parn");
  const S = JSON.parse(data.s);
  const res = await fetch(app.url + "/api/doc?p=chars/parn", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ s: JSON.stringify(change(S)), sum: data.sum }),
  });
  assert.equal(res.status, 200);
}
const dismiss = (id) => fetch(app.url + `/api/notices/${id}/dismiss`, { method: "POST" });

test("lists only undismissed sticky notices, and dismissing removes them", async () => {
  await dmWrite((S) => ({ ...S, hp: "10", cd: [...S.cd, { n: "Prone" }] }));
  const list = await get("/api/notices/parn");
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, "cond");
  assert.equal(list[0].text, "DM: you are Prone");
  assert.equal(list[0].sticky, true);
  assert.equal(typeof list[0].id, "number");
  assert.equal(typeof list[0].createdAt, "number");

  const res = await dismiss(list[0].id);
  assert.deepEqual(await res.json(), { ok: true });
  assert.deepEqual(await get("/api/notices/parn"), []);
  const ev = await events.next((e) => Array.isArray(e.dismissed) && e.dismissed[0] === list[0].id);
  assert.equal(ev.p, "chars/parn");
  assert.equal(ev.source, "player");
  assert.equal(ev.fields, undefined);
});

test("dismissing a DM message marks it seen", async () => {
  await dmWrite((S) => ({ ...S, dmm: [{ i: "m1", f: "dm", t: "Roll perception", at: 1 }] }));
  const msg = (await get("/api/notices/parn")).find((n) => n.kind === "msg");
  assert.equal(msg.ref, "m1");
  await dismiss(msg.id);
  const messages = JSON.parse(getFieldsMap(db, "parn")._dmMessages);
  assert.equal(messages.find((m) => m.i === "m1").sn, true);
});

test("dismissing an unknown notice is 404", async () => {
  const res = await dismiss(999999);
  assert.equal(res.status, 404);
});

test("a DM message is announced without its text in the event", async () => {
  await dmWrite((S) => ({ ...S, dmm: [...S.dmm, { i: "m7", f: "dm", t: "Tajné", at: 1 }] }));
  const ev = await events.next((e) => e.source === "dm" && e.messages === true);
  assert.equal(ev.p, "chars/parn");
  assert.equal(ev.fields?._dmMessages, undefined);
});

test("a message the DM deleted closes its toast", async () => {
  await dmWrite((S) => ({ ...S, dmm: [...S.dmm, { i: "m8", f: "dm", t: "Oops", at: 1 }] }));
  const msg = (await get("/api/notices/parn")).find((n) => n.ref === "m8");
  await dmWrite((S) => ({ ...S, dmm: S.dmm.filter((m) => m.i !== "m8") }));
  assert.equal((await get("/api/notices/parn")).some((n) => n.ref === "m8"), false);
  const ev = await events.next((e) => Array.isArray(e.dismissed) && e.dismissed.includes(msg.id));
  assert.equal(ev.source, "dm");
});

test("closing a message's toast tells open sheets it was read", async () => {
  await dmWrite((S) => ({ ...S, dmm: [...S.dmm, { i: "m9", f: "dm", t: "Ahoj", at: 1 }] }));
  const msg = (await get("/api/notices/parn")).find((n) => n.ref === "m9");
  await dismiss(msg.id);
  const ev = await events.next((e) => Array.isArray(e.dismissed) && e.dismissed[0] === msg.id);
  assert.equal(ev.messages, true);
});
