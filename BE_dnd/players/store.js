// Lists of characters of the players, and the trash. Characters themselves stay in `fields`: the trash is
// only a mark, so nothing is lost by it.

const { getFieldsMap, isTrashed, writeFields } = require("../adapter/characters");
const { isAllowedField } = require("../sheet/catalogue");
const { PLAYER_LENGTH, RESERVED, addressProblem, oneLine, playerKey } = require("./names");

const LABEL_LENGTH = 40;
const MOST_FIELDS = 200;
const FIELD_LENGTH = 20_000;
// the player's things: a new character never starts with any
const THINGS = new Set(["equipment", "cp", "sp", "ep", "gp", "pp", "_wallets"]);
const isFields = (fields) =>
  Boolean(fields && typeof fields === "object" && !Array.isArray(fields)) &&
  Object.keys(fields).length <= MOST_FIELDS &&
  Object.entries(fields).every(([name, value]) => isAllowedField(name) && !THINGS.has(name) && typeof value === "string" && value.length <= FIELD_LENGTH);
const FILLED = "TRIM(COALESCE(value, ''), ' ' || CHAR(9, 10, 13)) <> ''";
const cut = (text, length) => oneLine(text).slice(0, length).trim();

function createStore(db) {
  const sql = (text) => db.prepare(text);
  const getPlayer = sql("SELECT id, name, new_sheet FROM players WHERE id = ?");
  const getLines = sql("SELECT entity_id AS id, label FROM player_characters WHERE player_id = ? ORDER BY position, entity_id");
  const getField = sql("SELECT value FROM fields WHERE entity_id = ? AND field_name = ?");
  const getFilled = sql(`SELECT 1 FROM fields WHERE entity_id = ? AND ${FILLED} LIMIT 1`);
  const getIds = sql("SELECT DISTINCT entity_id AS id FROM fields UNION SELECT entity_id FROM trashed");
  const getPlayerNames = sql("SELECT entity_id AS id, value FROM fields WHERE field_name = 'playerName' ORDER BY entity_id");
  const setPosition = sql("UPDATE player_characters SET position = ? WHERE player_id = ? AND entity_id = ?");

  const exists = (id) => Boolean(getFilled.get(id));
  const field = (id, name) => oneLine(getField.get(id, name)?.value);
  const about = (id, label = "") => ({ id, name: field(id, "characterName") || id.trim(), label, classAndLevel: field(id, "classAndLevel") });
  const plain = (id) => oneLine(id).toLowerCase();
  const sameAddress = (id) => getIds.all().map((r) => r.id).filter((x) => plain(x) === plain(id));

  const player = (key) => getPlayer.get(key) ?? null;

  function list(key) {
    const found = player(key);
    if (!found) return null;
    const lines = getLines.all(key).filter((l) => exists(l.id)).map((l) => about(l.id, l.label));
    const listed = new Set(lines.map((l) => l.id));
    const suggested = getPlayerNames.all().filter((r) => playerKey(r.value) === key && !listed.has(r.id) && !isTrashed(db, r.id) && !RESERVED.has(r.id.toLowerCase()));
    return {
      name: found.name,
      newSheet: Boolean(found.new_sheet),
      characters: lines.filter((l) => !isTrashed(db, l.id)),
      trashed: lines.filter((l) => isTrashed(db, l.id)),
      suggestions: suggested.map((r) => about(r.id)),
    };
  }

  // the exact address, else the only one that differs in capitals
  function find(address) {
    const asked = typeof address === "string" ? address.trim() : "";
    const exact = [address, asked].find((id) => typeof id === "string" && exists(id));
    const all = exact !== undefined ? [exact] : sameAddress(asked).filter(exists);
    if (!all.length || RESERVED.has(all[0].toLowerCase())) return { problem: "Postava s touhle adresou neexistuje.", missing: true };
    if (all.length > 1) return { problem: `Takových adres je víc, napiš ji přesně: ${all.sort().join(", ")}.` };
    return isTrashed(db, all[0]) ? { problem: "Tahle postava je v koši. Otevři její adresu a obnov ji.", trashed: all[0] } : { id: all[0] };
  }

  function add(key, id) {
    sql(
      `INSERT OR IGNORE INTO player_characters (player_id, entity_id, label, position)
       SELECT ?, ?, '', COALESCE(MAX(position), 0) + 1 FROM player_characters WHERE player_id = ?`,
    ).run(key, id, key);
  }

  const move = db.transaction((key, id, by) => {
    const order = getLines.all(key).map((l) => l.id);
    const seen = order.filter((x) => exists(x) && !isTrashed(db, x));
    const at = seen.indexOf(id);
    const other = at < 0 ? undefined : seen[at + by];
    if (other === undefined) return;
    const next = order.map((x) => (x === id ? other : x === other ? id : x));
    next.forEach((x, i) => setPosition.run(i + 1, key, x));
  });

  const create = db.transaction(({ id, name, key, fields = {} }) => {
    if (!isFields(fields)) return { problem: "Takhle postavu vytvořit nejde.", bad: true };
    const characterName = cut(name, 200);
    if (!characterName) return { problem: "Napiš jméno postavy." };
    const problem = addressProblem(id) || (sameAddress(id).some((x) => exists(x) || isTrashed(db, x)) ? "Tuhle adresu už má jiná postava, zkus jinou." : "");
    if (problem) return { problem };
    writeFields(db, id, { ...fields, characterName, playerName: player(key).name });
    add(key, id);
    return { id };
  });

  return {
    player,
    list,
    find,
    add,
    move,
    create,
    exists,
    about,
    fields: (id) => getFieldsMap(db, id),
    isTrashed: (id) => isTrashed(db, id),
    createPlayer: (name) =>
      sql("INSERT OR IGNORE INTO players (id, name, new_sheet, created_at) VALUES (?, ?, 0, ?)").run(playerKey(name), cut(name, PLAYER_LENGTH), Date.now()),
    setNewSheet: (key, on) => sql("UPDATE players SET new_sheet = ? WHERE id = ?").run(on ? 1 : 0, key),
    remove: (key, id) => sql("DELETE FROM player_characters WHERE player_id = ? AND entity_id = ?").run(key, id),
    rename: (key, id, label) => sql("UPDATE player_characters SET label = ? WHERE player_id = ? AND entity_id = ?").run(cut(label, LABEL_LENGTH), key, id),
    trash: (id) => sql("INSERT OR IGNORE INTO trashed (entity_id, deleted_at) VALUES (?, ?)").run(id, Date.now()),
    restore: (id) => sql("DELETE FROM trashed WHERE entity_id = ?").run(id),
  };
}

module.exports = { createStore };
