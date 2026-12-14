// The field catalogue shared with the new sheet: which field names may be saved.
const CATALOGUE = require("../../shared/sheetCatalogue.json");

const ids = new Set(CATALOGUE.fields.map((f) => f.id));
const patterns = CATALOGUE.patterns.map((p) => new RegExp(p.pattern));

// "_layout" holds the character's saved views; other "_" names stay server-only.
function isAllowedField(name) {
  if (typeof name !== "string") return false;
  if (name === "_layout") return true;
  return ids.has(name) || patterns.some((re) => re.test(name));
}

module.exports = { CATALOGUE, isAllowedField };
