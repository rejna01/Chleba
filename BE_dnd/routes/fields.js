const express = require("express");
const router = express.Router();

// Fields holding many things in one text: saved only over the text the change was based on.
const COMPARED = new Set(["_layout", "_choices", "_feats", "_used", "_counters", "_levelUps", "_companions", "_wildShape", "_weapons", "_spells", "_wallets", "_cheatSheet", "_conditions", "_exh", "_conc", "_rest", "_auras"]);
const path = require("path");
const db = require("../db/db");
const { hub } = require("../live/hub");
const fs = require("fs");
const { isAllowedField } = require("../sheet/catalogue");
const { refuseTrashed } = require("../players/refuseTrashed");

// Načtení layoutu jen při startu
const layoutPath = path.join(__dirname, "../layouts/characterSheet.json");
const layout = JSON.parse(fs.readFileSync(layoutPath, "utf8"));

/**
 * GET /fields/:id
 * Vrací layout obohacený o hodnoty z DB
 */
router.get("/:id", (req, res) => {
  const entityId = req.params.id;

  // Načteme všechny field values pro tuto postavu
  const rows = db
    .prepare("SELECT field_name, value FROM fields WHERE entity_id = ?")
    .all(entityId);

  // Mapujeme field_name → value
  const valuesMap = {};
  rows.forEach((r) => {
    valuesMap[r.field_name] = r.value;
  });

  // Vytvoříme výstup
  const result = {
    ...layout, // viewBox a případně jiné info z layoutu
    id: entityId, // přepíše id layoutu na id entity
    fields: layout.fields.map((f) => ({
      ...f,
      value: valuesMap[f.id] || "",
    })),
  };

  res.json(result);
});

/**
 * GET /fields/:id/values
 * The new sheet: { name: value } of every stored field it may show, plus _layout.
 * Hidden DM data (_inventory, _dm) is never sent.
 */
router.get("/:id/values", (req, res) => {
  const rows = db
    .prepare("SELECT field_name, value FROM fields WHERE entity_id = ?")
    .all(req.params.id);
  const values = {};
  for (const r of rows) {
    if (isAllowedField(r.field_name)) values[r.field_name] = r.value == null ? "" : String(r.value);
  }
  res.json(values);
});

/**
 * PUT /fields
 * Uloží nebo aktualizuje jednu hodnotu
 * Body: { id: "char_001", nameOfField: "strength", value: 16 }
 */
router.put("/", refuseTrashed, (req, res) => {
  const { id, nameOfField, value } = req.body;

  if (!id || !nameOfField) {
    return res.status(400).json({ error: "id a nameOfField jsou povinné" });
  }

  // only names from the field catalogue (and _layout) may be saved
  if (!isAllowedField(nameOfField)) {
    return res.status(400).json({ error: "Neznámý field_name" });
  }
  let storedValue = value;
  if (!isNaN(value) && value !== "") {
    storedValue = Number(value); // uloží jako number
  }
  // `expected` is the stored text this change was based on. If another device stored something
  // else meanwhile, refuse, so its views or notes aren't lost; the sheet tries again.
  if (COMPARED.has(nameOfField)) {
    const row = db
      .prepare("SELECT value FROM fields WHERE entity_id = ? AND field_name = ?")
      .get(id, nameOfField);
    const current = row?.value ?? "";
    if (current !== (req.body.expected ?? "") && current !== value) {
      return res.status(409).json({ error: "Mezitím se to změnilo jinde", current });
    }
    if (current === value) return res.json({ success: true });
  }
  // a calculated value must not replace what the player wrote on another device
  if (req.body.ifEmpty) {
    const row = db
      .prepare("SELECT value FROM fields WHERE entity_id = ? AND field_name = ?")
      .get(id, nameOfField);
    const current = String(row?.value ?? "");
    if (current.trim() && current !== String(value)) {
      return res.status(409).json({ error: "Pole už je vyplněné", current });
    }
  }
  // INSERT OR REPLACE
  db.prepare(
    "INSERT OR REPLACE INTO fields (entity_id, field_name, value) VALUES (?, ?, ?)"
  ).run(id, nameOfField, value);

  // saved views are large and no one listens for them
  if (nameOfField !== "_layout") {
    hub.broadcast({
      p: "chars/" + id,
      source: "player",
      fields: { [nameOfField]: value == null ? "" : String(value) },
    });
  }
  res.json({ success: true });
});

const MOST_CHANGES = 100;
const isChange = (c) =>
  c && isAllowedField(c.nameOfField) && typeof c.value === "string" && typeof c.expected === "string";

/**
 * PUT /fields/many
 * Body: { id, changes: [{ nameOfField, value, expected }] }. Stores all of them or none: each only
 * over the text it was based on (`expected`). When all of them already have the new text, it is taken for
 * the same request sent again, except with `first: true`: then somebody else stored it.
 */
router.put("/many", refuseTrashed, (req, res) => {
  const { id, changes, first } = req.body;
  const valid = id && Array.isArray(changes) && changes.length > 0 && changes.length <= MOST_CHANGES && changes.every(isChange);
  if (!valid || new Set(changes.map((c) => c.nameOfField)).size !== changes.length) {
    return res.status(400).json({ error: "Neplatné změny" });
  }
  const read = db.prepare("SELECT value FROM fields WHERE entity_id = ? AND field_name = ?");
  const write = db.prepare("INSERT OR REPLACE INTO fields (entity_id, field_name, value) VALUES (?, ?, ?)");
  const current = db.transaction(() => {
    const differs = {}; // all of them, so the caller never mixes new and old values
    let same = first !== true;
    for (const { nameOfField, value, expected } of changes) {
      const stored = String(read.get(id, nameOfField)?.value ?? "");
      if (stored !== expected) differs[nameOfField] = stored;
      if (stored !== value) same = false;
    }
    if (Object.keys(differs).length && !same) return differs;
    for (const c of changes) write.run(id, c.nameOfField, c.value);
    return null;
  })();
  if (current) {
    return res.status(409).json({ error: "Mezitím se to změnilo jinde", current });
  }
  hub.broadcast({
    p: "chars/" + id,
    source: "player",
    fields: Object.fromEntries(changes.map((c) => [c.nameOfField, c.value])),
  });
  res.json({ success: true });
});

module.exports = router;
