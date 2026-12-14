process.env.DB_FILE = ":memory:";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const db = require("../db/db");
const {
  getFieldsMap,
  isJournalCharacter,
  listJournalIds,
  writeFields,
} = require("../adapter/characters");

const put = db.prepare(
  "INSERT OR REPLACE INTO fields (entity_id, field_name, value) VALUES (?, ?, ?)",
);
put.run("parn", "characterName", "Parn");
put.run("dummy", "characterName", "Dummy");
put.run("empty", "strength", "10");
put.run("Bad_Id", "characterName", "Bad");

test("only named, valid, non-dummy records are journal characters", () => {
  assert.deepEqual(listJournalIds(db), ["parn"]);
  assert.equal(isJournalCharacter(db, "parn"), true);
  assert.equal(isJournalCharacter(db, "dummy"), false);
  assert.equal(isJournalCharacter(db, "empty"), false);
  assert.equal(isJournalCharacter(db, "Bad_Id"), false);
  assert.equal(isJournalCharacter(db, "nobody"), false);
});

test("writeFields round-trips through getFieldsMap", () => {
  writeFields(db, "parn", { currentHitPoints: "60", _exh: "2" });
  const f = getFieldsMap(db, "parn");
  assert.equal(f.characterName, "Parn");
  assert.equal(f.currentHitPoints, "60");
  assert.equal(f._exh, "2");
});
