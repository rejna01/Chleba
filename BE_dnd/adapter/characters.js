// SQLite access for the DM Screen connection.

const ID = /^[a-z0-9-]+$/;
const EXCLUDED = new Set(["dummy", "dm"]);

function getFieldsMap(db, id) {
  const map = {};
  for (const row of db
    .prepare("SELECT field_name, value FROM fields WHERE entity_id = ?")
    .all(id)) {
    map[row.field_name] = row.value == null ? "" : String(row.value);
  }
  return map;
}

function isJournalCharacter(db, id) {
  if (!ID.test(String(id)) || EXCLUDED.has(id)) return false;
  const row = db
    .prepare(
      "SELECT value FROM fields WHERE entity_id = ? AND field_name = 'characterName'",
    )
    .get(id);
  return !!(row && String(row.value ?? "").trim());
}

function listJournalIds(db) {
  return db
    .prepare(
      "SELECT DISTINCT entity_id FROM fields WHERE field_name = 'characterName' AND TRIM(COALESCE(value, '')) <> '' ORDER BY entity_id",
    )
    .all()
    .map((r) => r.entity_id)
    .filter((id) => ID.test(id) && !EXCLUDED.has(id));
}

function writeFields(db, id, changes) {
  const put = db.prepare(
    "INSERT OR REPLACE INTO fields (entity_id, field_name, value) VALUES (?, ?, ?)",
  );
  db.transaction(() => {
    for (const [name, value] of Object.entries(changes)) put.run(id, name, value);
  })();
}

module.exports = { getFieldsMap, isJournalCharacter, listJournalIds, writeFields };
