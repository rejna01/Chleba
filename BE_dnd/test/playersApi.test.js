process.env.DB_FILE = ":memory:";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const db = require("../db/db");
const { writeFields, getFieldsMap } = require("../adapter/characters");
const { createApp } = require("../app");
const { stubFriend, listen, openEvents } = require("./helpers/server");

let app, friend;
before(async () => {
  friend = await stubFriend();
  process.env.FRIEND_API_URL = friend.url;
  writeFields(db, "Orin", { characterName: "Orin", strength: "10" });
  writeFields(db, "Lia", { characterName: "Lia" });
  app = await listen(createApp());
});
after(async () => {
  await app.close();
  await friend.close();
});

const call = async (method, path, body) => {
  const res = await fetch(app.url + path, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  return [res.status, await res.json()];
};
const ids = ([, list]) => list.characters.map((c) => c.id);

test("a player's list", async () => {
  assert.equal((await call("GET", "/api/players/Alex"))[0], 404);
  assert.equal((await call("POST", "/api/players/Alex/characters", { id: "Orin" }))[0], 404); // no list by mistake
  assert.equal((await call("POST", "/api/players/%2F"))[0], 400);
  assert.deepEqual((await call("POST", "/api/players/Alex"))[1], { name: "Alex", newSheet: false, characters: [], trashed: [], suggestions: [] });
  assert.deepEqual(ids(await call("POST", "/api/players/alex/characters", { id: "orin" })), ["Orin"]);
  assert.deepEqual(ids(await call("POST", "/api/players/alex/characters", { id: "Lia" })), ["Orin", "Lia"]);
  assert.deepEqual(ids(await call("PUT", "/api/players/alex/characters/Lia", { move: -1 })), ["Lia", "Orin"]);
  assert.equal((await call("PUT", "/api/players/alex/characters/Lia", { label: "L." }))[1].characters[0].label, "L.");
  for (const body of [{}, { move: 5 }, { label: 1 }]) assert.equal((await call("PUT", "/api/players/alex/characters/Lia", body))[0], 400);
  assert.deepEqual(ids(await call("DELETE", "/api/players/alex/characters/Lia")), ["Orin"]);
  assert.equal((await call("PUT", "/api/players/alex", { newSheet: true }))[1].newSheet, true);
  const [status, missing] = await call("POST", "/api/players/alex/characters", { id: "nobody" });
  assert.deepEqual([status, missing.missing], [404, true]);
});

test("two new characters of one address", async () => {
  const create = (characterName) => call("POST", "/api/players/alex/characters", { id: "Newt", characterName });
  const answers = await Promise.all([create("First"), create("Second")]);
  assert.deepEqual(answers.map((a) => a[0]).sort(), [200, 409]);
  assert.equal(getFieldsMap(db, "Newt").characterName, answers[0][0] === 200 ? "First" : "Second");
});

test("nobody writes to a character in the trash", async () => {
  const before = getFieldsMap(db, "Orin");
  assert.equal((await call("POST", "/api/characters/Orin/trash", { confirm: "Lia" }))[0], 400);
  assert.deepEqual((await call("GET", "/api/characters/Orin"))[1], { trashed: false });
  assert.equal((await call("POST", "/api/characters/Orin/trash", { confirm: " orin " }))[0], 200);
  assert.deepEqual((await call("GET", "/api/characters/Orin"))[1], { trashed: true, name: "Orin" });

  assert.equal((await call("PUT", "/api/fields", { id: "Orin", nameOfField: "strength", value: "12" }))[0], 410);
  assert.equal((await call("PUT", "/api/fields/many", { id: "Orin", changes: [{ nameOfField: "strength", value: "12", expected: "10" }] }))[0], 410);
  const form = new FormData();
  form.set("id", "Orin");
  form.set("nameOfField", "characterImage");
  form.set("image", new Blob(["x"], { type: "image/png" }), "x.png");
  assert.equal((await fetch(app.url + "/api/fileUpload/image", { method: "POST", body: form })).status, 410);
  assert.equal((await call("PUT", "/api/fileUpload", { id: "Orin", nameOfField: "characterImage" }))[0], 410);
  // the DM Screen: not passed to the friend's server, where it would make a second one
  const asked = friend.requests.length;
  assert.deepEqual((await call("GET", "/api/doc?p=chars/Orin"))[1], { exists: false });
  assert.equal((await call("PUT", "/api/doc?p=chars/Orin", { s: "{}" }))[0], 410);
  assert.equal(friend.requests.length, asked);

  assert.deepEqual(getFieldsMap(db, "Orin"), before);
  assert.equal((await call("POST", "/api/characters/Orin/restore"))[0], 200);
  assert.equal((await call("PUT", "/api/fields", { id: "Orin", nameOfField: "strength", value: "12" }))[0], 200);
  assert.equal((await call("POST", "/api/characters/nobody/trash", { confirm: "nobody" }))[0], 404);
  assert.equal((await call("POST", "/api/characters/nobody/restore"))[0], 404);
});

test("other devices and the DM hear about the trash, and a toast changes nothing in it", async () => {
  const events = await openEvents(app.url);
  writeFields(db, "Lia", { _dmMessages: JSON.stringify([{ id: "abcdef1", from: "dm", tx: "Hi", ts: 1 }]) });
  const notice = db.prepare("INSERT INTO notices (entity_id, kind, text, sticky, ref, created_at) VALUES ('Lia', 'msg', 'Hi', 1, 'abcdef1', 1)").run().lastInsertRowid;
  await call("POST", "/api/characters/Lia/trash", { confirm: "Lia" });
  await events.next((e) => e.p === "chars/Lia" && e.trashed === true);
  const before = getFieldsMap(db, "Lia");
  assert.equal((await call("POST", `/api/notices/${notice}/dismiss`))[0], 410);
  assert.deepEqual(getFieldsMap(db, "Lia"), before);
  assert.equal(db.prepare("SELECT dismissed_at FROM notices WHERE id = ?").get(notice).dismissed_at, null);
  await call("POST", "/api/characters/Lia/restore");
  await events.next((e) => e.p === "chars/Lia" && e.trashed === false);
  events.close();
});

test("characters of the friend's server are left alone", async () => {
  await call("POST", "/api/players/Sam");
  const [status, body] = await call("POST", "/api/players/sam/characters", { id: "theirs", characterName: "Mine" });
  assert.deepEqual([status, Boolean(body.error), getFieldsMap(db, "theirs")], [409, true, {}]);
  writeFields(db, "noname", { strength: "10" }); // the DM never sees ours without a name
  await call("POST", "/api/characters/noname/trash", { confirm: "noname" });
  assert.equal((await call("GET", "/api/doc?p=chars/noname"))[1].friend, true);
});

test("any player's name works, in any capitals of the address", async () => {
  assert.equal((await call("POST", "/api/players/characters"))[1].name, "characters");
  assert.equal((await call("POST", "/api/players/Nobody/Characters", { id: "Orin" }))[0], 404);
  assert.equal((await call("POST", "/api/players/Nobody/characters/", { id: "Orin" }))[0], 404);
  assert.equal(db.prepare("SELECT count(*) n FROM player_characters WHERE player_id = 'nobody'").get().n, 0);
});

test("creating with fields over the API", async () => {
  const events = await openEvents(app.url);
  await call("POST", "/api/players/Sam");
  const create = (fields) => call("POST", "/api/players/sam/characters", { id: "Wren", characterName: "Wren", fields });
  assert.equal((await create({ equipment: "Sword" }))[0], 400);
  assert.deepEqual(getFieldsMap(db, "Wren"), {});
  const answers = await Promise.all([create({ strength: "12" }), create({ strength: "13" })]);
  assert.deepEqual(answers.map((a) => a[0]).sort(), [200, 409]);
  const stored = getFieldsMap(db, "Wren");
  assert.equal(stored.strength, answers[0][0] === 200 ? "12" : "13");
  const event = await events.next((e) => e.p === "chars/Wren");
  assert.deepEqual(event.fields, stored);
  events.close();
});
