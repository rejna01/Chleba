process.env.DB_FILE = ":memory:";

const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const db = require("../db/db");
const { writeFields, getFieldsMap, listJournalIds, isJournalCharacter } = require("../adapter/characters");
const { playerKey, addressProblem } = require("../players/names");
const { createStore } = require("../players/store");

const store = createStore(db);
const ids = (key = "alex") => store.list(key).characters.map((c) => c.id);

beforeEach(() => {
  for (const t of ["fields", "players", "player_characters", "trashed"]) db.exec(`DELETE FROM ${t}`);
  writeFields(db, "Orin", { characterName: "Orin\nthe Old", classAndLevel: "Bard 3", playerName: " ALEX\n" });
  writeFields(db, "Lia", { characterName: "Lia", playerName: "Alexa" });
  writeFields(db, "Ruda\n", { characterName: "Ruda" });
  writeFields(db, "empty", { characterName: "  \n" });
  store.createPlayer("Alex");
});

test("one player however the name is typed", () => {
  for (const name of [" Žofie  Malá ", "žofie malá", "Žofie Malá".normalize("NFD")]) assert.equal(playerKey(name), "žofie malá");
  for (const name of ["", "  ", "/", "a/b", "a?", "..", "x".repeat(41), null, 5, {}]) assert.equal(playerKey(name), null);
});

test("addresses", () => {
  for (const id of ["Orin", "a-b_1"]) assert.equal(addressProblem(id), "");
  for (const id of ["", "a b", "č", "a/b", "x".repeat(121), "Player", "api", "DM", "dummy", null]) assert.ok(addressProblem(id), String(id));
});

test("a player is created once and nothing is made by asking", () => {
  store.createPlayer("ALEX");
  assert.deepEqual([store.player("alex").name, store.player("sam"), store.list("sam")], ["Alex", null, null]);
  assert.equal(db.prepare("SELECT count(*) n FROM players").get().n, 1);
});

test("a character is found by its address", () => {
  assert.deepEqual(store.find("ORIN"), { id: "Orin" });
  assert.deepEqual(store.find(" Orin "), { id: "Orin" });
  assert.deepEqual(store.find("ruda"), { id: "Ruda\n" });
  writeFields(db, "orin", { characterName: "Another" });
  assert.deepEqual(store.find("orin"), { id: "orin" });
  assert.ok(store.find("ORIN").problem.includes("Orin, orin"));
  writeFields(db, "dummy", { characterName: "Test" });
  for (const id of ["nobody", "empty", "dummy", "", null]) assert.ok(store.find(id).problem, String(id));
});

test("adding, order and taking off", () => {
  for (const id of ["Orin", "Lia", "Orin", "Ruda\n"]) store.add("alex", id);
  assert.deepEqual(ids(), ["Orin", "Lia", "Ruda\n"]);
  store.move("alex", "Ruda\n", -1);
  assert.deepEqual(ids(), ["Orin", "Ruda\n", "Lia"]);
  store.move("alex", "Orin", -1);
  store.move("alex", "Lia", 1);
  store.move("alex", "nobody", 1);
  assert.deepEqual(ids(), ["Orin", "Ruda\n", "Lia"]);
  store.trash("Ruda\n");
  store.move("alex", "Lia", -1); // over the one in the trash, which isn't seen
  assert.deepEqual(ids(), ["Lia", "Orin"]);
  store.remove("alex", "Lia");
  assert.deepEqual([ids(), getFieldsMap(db, "Lia").characterName], [["Orin"], "Lia"]);
});

test("a name only for the list", () => {
  store.add("alex", "Orin");
  assert.deepEqual(store.list("alex").characters[0], { id: "Orin", name: "Orin the Old", label: "", classAndLevel: "Bard 3" });
  store.rename("alex", "Orin", `  ${"old ".repeat(20)}`);
  assert.equal(store.list("alex").characters[0].label.length, 39);
  assert.equal(getFieldsMap(db, "Orin").characterName, "Orin\nthe Old");
  store.rename("alex", "Orin", " ");
  assert.equal(store.list("alex").characters[0].label, "");
});

test("suggestions are only for the same player name", () => {
  const suggested = () => store.list("alex").suggestions.map((c) => c.id);
  assert.deepEqual(suggested(), ["Orin"]);
  store.trash("Orin");
  assert.deepEqual(suggested(), []);
  store.restore("Orin");
  store.add("alex", "Orin");
  assert.deepEqual(suggested(), []);
});

test("a new character never takes an address over", () => {
  store.trash("Lia");
  for (const id of ["Orin", "ORIN", "lia", "ruda", "player", "a b"]) {
    assert.ok(store.create({ id, name: "New", key: "alex" }).problem, id);
  }
  assert.ok(store.create({ id: "new", name: "  ", key: "alex" }).problem);
  assert.deepEqual(store.create({ id: "new", name: " New ", key: "alex" }), { id: "new" });
  assert.deepEqual([getFieldsMap(db, "new"), ids()], [{ characterName: "New", playerName: "Alex" }, ["new"]]);
});

test("the trash only marks", () => {
  store.add("alex", "Orin");
  const all = () => db.prepare("SELECT * FROM fields ORDER BY 1, 2").all();
  const before = all();
  store.trash("Orin");
  store.trash("Orin");
  assert.deepEqual(all(), before);
  assert.deepEqual([ids(), store.list("alex").trashed.map((c) => c.id)], [[], ["Orin"]]);
  assert.deepEqual([isJournalCharacter(db, "Orin"), listJournalIds(db).includes("Orin"), store.isTrashed("Orin")], [false, false, true]);
  assert.equal(store.find("orin").trashed, "Orin");
  store.restore("Orin");
  assert.deepEqual([all(), ids(), isJournalCharacter(db, "Orin")], [before, ["Orin"], true]);
});

test("an address with only empty fields can be used, one with accents is found", () => {
  assert.deepEqual(store.create({ id: "empty", name: "New", key: "alex" }), { id: "empty" });
  writeFields(db, "jméno", { characterName: "Someone" });
  assert.deepEqual(store.find("JMÉNO".normalize("NFD")), { id: "jméno" });
});

test("a new character with its fields: all of them or nothing", () => {
  const made = (id, fields) => store.create({ id, name: "Mira", key: "alex", fields });
  assert.deepEqual(made("Mira", { strength: "12", stealthCheckbox: "1.0", _classes: "[]", characterName: "Other", playerName: "Other" }), { id: "Mira" });
  assert.deepEqual(getFieldsMap(db, "Mira"), { strength: "12", stealthCheckbox: "1.0", _classes: "[]", characterName: "Mira", playerName: store.player("alex").name });
  const many = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`spellLevel1Spells${i}`, "x"]));
  const bad = [{ equipment: "Sword" }, { _inventory: "[]" }, { _dm: "{}" }, { gp: "5" }, { _wallets: "[]" }, { nonsense: "1" }, { strength: 12 }, { strength: null }, ["x"], "text", null, { feats: "x".repeat(20001) }, many];
  for (const fields of bad) {
    const r = made("Nope", fields);
    assert.deepEqual([r.bad, Boolean(r.problem)], [true, true], JSON.stringify(fields)?.slice(0, 60));
  }
  assert.deepEqual(getFieldsMap(db, "Nope"), {});
  assert.equal(store.list("alex").characters.some((c) => c.id === "Nope"), false);
  const before = getFieldsMap(db, "Mira");
  assert.ok(made("MIRA", { strength: "1" }).problem);
  assert.deepEqual([getFieldsMap(db, "Mira"), getFieldsMap(db, "MIRA")], [before, {}]);
});
