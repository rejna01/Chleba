const Database = require("better-sqlite3");
const path = require("path");

// cesta k SQLite souboru (DB_FILE=":memory:" pro testy)
const dbFile =
  process.env.DB_FILE || path.join(__dirname, "../data/database.db");

// otevře DB (vytvoří, pokud neexistuje)
const db = new Database(dbFile);

// Inicializace tabulky fields, pokud neexistuje
db.exec(`
  CREATE TABLE IF NOT EXISTS fields (
    entity_id TEXT NOT NULL,
    field_name TEXT NOT NULL,
    value TEXT,
    PRIMARY KEY (entity_id, field_name)
  );
  CREATE TABLE IF NOT EXISTS notices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    text TEXT NOT NULL,
    sticky INTEGER NOT NULL,
    ref TEXT,
    created_at INTEGER NOT NULL,
    dismissed_at INTEGER
  );
`);

// exportujeme instanci DB pro použití v routes
module.exports = db;
