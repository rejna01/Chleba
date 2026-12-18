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

const url = (path) => app.url + "/api/messages/" + path;
const get = (path) => fetch(url(path)).then((r) => r.json());
const post = (path, body) =>
  fetch(url(path), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const stored = () => JSON.parse(getFieldsMap(db, "parn")._dmMessages);
const setStored = (list) => writeFields(db, "parn", { _dmMessages: JSON.stringify(list) });
const fromDm = (i) => ({ i, f: "dm", t: "Zpráva " + i, at: 1 });

// a DM message with its sticky toast, as a DM write leaves it
function dmMessage(i) {
  setStored([...stored(), fromDm(i)]);
  const info = db
    .prepare(
      "INSERT INTO notices (entity_id, kind, text, sticky, ref, created_at, dismissed_at) VALUES ('parn', 'msg', ?, 1, ?, 1, NULL)",
    )
    .run("💬 DM: Zpráva " + i, i);
  return Number(info.lastInsertRowid);
}
const openToasts = () =>
  db.prepare("SELECT ref FROM notices WHERE entity_id = 'parn' AND dismissed_at IS NULL").all().map((r) => r.ref);

test("reading the conversation", async () => {
  setStored([fromDm("a1")]);
  assert.deepEqual(await get("parn"), { messages: [fromDm("a1")], dm: true });
});

test("sending stores the message with the server's time and tells everybody", async () => {
  setStored([]);
  const before = Date.now();
  const res = await post("parn", { i: "abc123", t: "  Mám 17. Co vidím?  " });
  assert.equal(res.status, 200);
  const { messages } = await res.json();
  assert.equal(messages.length, 1);
  assert.deepEqual({ ...messages[0], at: 0 }, { i: "abc123", f: "pl", t: "Mám 17. Co vidím?", at: 0 });
  assert.ok(messages[0].at >= before);
  assert.deepEqual(stored(), messages);
  const ev = await events.next((e) => e.p === "chars/parn" && e.messages === true && e.source === "player");
  assert.equal(ev.fields, undefined);
  const doc = await fetch(app.url + "/api/doc?p=chars/parn").then((r) => r.json());
  assert.deepEqual(JSON.parse(doc.data.s).dmm, messages);
});

test("the same message sent twice is stored once", async () => {
  setStored([]);
  assert.equal((await post("parn", { i: "twice1", t: "Ahoj" })).status, 200);
  assert.equal((await post("parn", { i: "twice1", t: "Ahoj" })).status, 200);
  assert.equal(stored().length, 1);
});

test("bad requests are refused", async () => {
  setStored([fromDm("bad1"), { i: "own111", f: "pl", t: "x", at: 1 }]);
  for (const body of [
    { i: "abc123", t: "" },
    { i: "abc123", t: "   " },
    { i: "abc123", t: "x".repeat(2001) },
    { i: "abc123" },
    { i: "ab", t: "Ahoj" },
    { i: "abc-123", t: "Ahoj" },
    { i: 123456, t: "Ahoj" },
  ])
    assert.equal((await post("parn", body)).status, 400, JSON.stringify(body).slice(0, 40));
  assert.equal((await post("parn/bad1/react", { r: "x" })).status, 400);
  assert.equal((await post("parn/seen", { ids: "bad1" })).status, 400);
  assert.equal((await post("parn/seen", { ids: [1] })).status, 400);
  assert.equal((await post("parn/seen", { ids: Array(201).fill("a") })).status, 400);
  assert.equal(stored().length, 2);
});

test("unknown characters and messages are not found", async () => {
  assert.equal((await fetch(url("nobody"))).status, 404);
  assert.equal((await post("nobody", { i: "abc123", t: "Ahoj" })).status, 404);
  setStored([{ i: "own222", f: "pl", t: "x", at: 1 }]);
  assert.equal((await post("parn/missing/react", { r: "u" })).status, 404);
  assert.equal((await post("parn/own222/react", { r: "u" })).status, 404);
});

test("a reaction marks the message read and closes its toast", async () => {
  setStored([]);
  const toast = dmMessage("r1");
  const res = await post("parn/r1/react", { r: "q" });
  assert.equal(res.status, 200);
  const m = stored().find((x) => x.i === "r1");
  assert.equal(m.r, "q");
  assert.equal(m.sn, true);
  assert.equal(typeof m.ra, "number");
  assert.equal(openToasts().includes("r1"), false);
  const ev = await events.next((e) => Array.isArray(e.dismissed) && e.dismissed.includes(toast));
  assert.equal(ev.messages, true);
  await post("parn/r1/react", { r: "u" });
  assert.equal(stored().find((x) => x.i === "r1").r, "u");
});

test("marking read closes the toasts with one event", async () => {
  setStored([]);
  const a = dmMessage("s1");
  const b = dmMessage("s2");
  const res = await post("parn/seen", { ids: ["s1", "s2"] });
  assert.equal(res.status, 200);
  assert.deepEqual(
    stored().map((m) => m.sn),
    [true, true],
  );
  const ev = await events.next((e) => Array.isArray(e.dismissed) && e.dismissed.includes(a));
  assert.deepEqual([...ev.dismissed].sort(), [a, b].sort());
});

test("marking read with nothing to change tells nobody", async () => {
  const count = () => events.events.filter((e) => e.p === "chars/parn").length;
  const before = count();
  const res = await post("parn/seen", { ids: ["s1", "nothing"] });
  assert.equal(res.status, 200);
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(count(), before);
});

test("a character outside the DM's party is marked", async () => {
  writeFields(db, "Z33v14n", { characterName: "Zeevian" });
  process.env.DM_PARTY = "Z33v14n";
  const other = await listen(createApp());
  delete process.env.DM_PARTY;
  let parn, zeevian;
  try {
    parn = await fetch(other.url + "/api/messages/parn").then((r) => r.json());
    zeevian = await fetch(other.url + "/api/messages/Z33v14n").then((r) => r.json());
  } finally {
    await other.close();
  }
  assert.equal(parn.dm, false);
  assert.equal(zeevian.dm, true);
});

test("a broken stored list doesn't stop reading nor sending", async () => {
  writeFields(db, "parn", { _dmMessages: "{" });
  assert.deepEqual(await get("parn"), { messages: [], dm: true });
  assert.equal((await post("parn", { i: "fix123", t: "Ahoj" })).status, 200);
  assert.equal(stored().length, 1);
  const doc = await fetch(app.url + "/api/doc?p=chars/parn").then((r) => r.json());
  assert.equal(JSON.parse(doc.data.s).dmm.length, 1);
});
