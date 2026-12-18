// The field catalogue shared with the new sheet: which field names may be saved.
const CATALOGUE = require("../../shared/sheetCatalogue.json");

const ids = new Set(CATALOGUE.fields.map((f) => f.id));
const patterns = CATALOGUE.patterns.map((p) => new RegExp(p.pattern));

// Hidden fields the sheet itself keeps: saved views, ticked books, picked classes, notes to features, feats,
// used amounts, own counters, the last level ups, companions, the forms of a druid, what weapon rows are made of, spells always prepared, wallets, emanations, the cheat sheet; and the state the DM changes
// too: conditions, exhaustion, concentration, and the modifier of the maximum HP.
// Other "_" names (the DM's data) stay server-only.
const SHEET_DATA = new Set(["_layout", "_books", "_classes", "_choices", "_feats", "_used", "_counters", "_levelUps", "_companions", "_wildShape", "_weapons", "_spells", "_wallets", "_cheatSheet", "_conditions", "_exh", "_conc", "_hpMaxMod", "_rest", "_auras"]);

function isAllowedField(name) {
  if (typeof name !== "string") return false;
  if (SHEET_DATA.has(name)) return true;
  return ids.has(name) || patterns.some((re) => re.test(name));
}

module.exports = { CATALOGUE, isAllowedField };
