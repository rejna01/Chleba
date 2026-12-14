process.env.DB_FILE = ":memory:";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const db = require("../db/db");

test("creates fields and notices tables", () => {
  const names = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((r) => r.name);
  assert.ok(names.includes("fields"));
  assert.ok(names.includes("notices"));
});

test("notice can be inserted without ref and dismissed_at", () => {
  const info = db
    .prepare(
      "INSERT INTO notices (entity_id, kind, text, sticky, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run("parn", "cond", "DM: you are Prone", 1, 1000);
  const row = db.prepare("SELECT * FROM notices WHERE id = ?").get(info.lastInsertRowid);
  assert.equal(row.ref, null);
  assert.equal(row.dismissed_at, null);
  assert.equal(row.text, "DM: you are Prone");
});
