// SQLite access for the DM Screen connection.

// Same id rule as the friend's server (SEG in its server.js); the DM Screen's
// bridge in index.html was changed to accept these too.
const ID = /^[A-Za-z0-9_-]{1,120}$/;
const EXCLUDED_LOWER = new Set(["dummy", "dm"]);
const EXCLUDED = { has: (id) => EXCLUDED_LOWER.has(String(id).toLowerCase()) };

function getFieldsMap(db, id) {
  const map = {};
  for (const row of db
    .prepare("SELECT field_name, value FROM fields WHERE entity_id = ?")
    .all(id)) {
    map[row.field_name] = row.value == null ? "" : String(row.value);
  }
  return map;
}

// In the trash: its fields stay, but nobody sees it or writes to it.
const isTrashed = (db, id) => Boolean(db.prepare("SELECT 1 FROM trashed WHERE entity_id = ?").get(String(id)));

function isJournalCharacter(db, id) {
  if (!ID.test(String(id)) || EXCLUDED.has(id) || isTrashed(db, id)) return false;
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
    .filter((id) => ID.test(id) && !EXCLUDED.has(id) && !isTrashed(db, id));
}

function writeFields(db, id, changes) {
  const put = db.prepare(
    "INSERT OR REPLACE INTO fields (entity_id, field_name, value) VALUES (?, ?, ?)",
  );
  db.transaction(() => {
    for (const [name, value] of Object.entries(changes)) put.run(id, name, value);
  })();
}

module.exports = { getFieldsMap, isJournalCharacter, isTrashed, listJournalIds, writeFields };
