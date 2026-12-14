// Builds shared/sheetCatalogue.json: every field the sheet knows.
// Source: the old sheet's field list (BE_dnd/layouts/characterSheet.json) plus the
// fields the PHB 2024 sheet adds. Run: node scripts/build-catalogue.js
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const layout = require(path.join(root, "BE_dnd/layouts/characterSheet.json"));

const label = (id) => {
  const words = id.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/([0-9])([A-Za-z])/g, "$1 $2");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

function typeOf(f) {
  if (f.id === "inspiration") return "inspiration";
  if (f.type === "img") return "img";
  if (f.type === "number" || f.type === "numebr") return "number";
  if (f.type === "checkbox")
    return f.id.startsWith("deathSaves") || f.id.endsWith("Prepared") ? "check" : "check3";
  return f.h >= 60 ? "longtext" : "text";
}

const ADDED = [
  ["level", "number"],
  ["subclass", "text"],
  ["size", "text"],
  ["speciesTraits", "longtext"],
  ["feats", "longtext"],
  ["classFeatures", "longtext"],
  ["weaponProficiencies", "longtext"],
  ["toolProficiencies", "longtext"],
  ["languages", "longtext"],
  ["armorTrainingLight", "check"],
  ["armorTrainingMedium", "check"],
  ["armorTrainingHeavy", "check"],
  ["armorTrainingShields", "check"],
  ["attunement1", "text"],
  ["attunement2", "text"],
  ["attunement3", "text"],
  ["spellcastingModifier", "number"],
];

const PATTERNS = [
  { pattern: "^(weaponName|weaponAttackBonus|weaponDamage|weaponNotes)\\d+$", type: "text" },
  { pattern: "^cantrips\\d+$", type: "text" },
  { pattern: "^spellLevel[1-9]Spells\\d+$", type: "text" },
  { pattern: "^(cantrips\\d+|spellLevel[1-9]Spells\\d+)(CastingTime|Range|Notes)$", type: "text" },
  {
    pattern: "^(cantrips\\d+|spellLevel[1-9]Spells\\d+)(Prepared|Concentration|Ritual|Material)$",
    type: "check",
  },
];

const fields = layout.fields.map((f) => ({ id: f.id, type: typeOf(f), label: label(f.id) }));
const known = new Set(fields.map((f) => f.id));
for (const [id, type] of ADDED) {
  if (known.has(id)) throw new Error("already a field: " + id);
  fields.push({ id, type, label: label(id) });
}

const out = path.join(root, "shared/sheetCatalogue.json");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ fields, patterns: PATTERNS }, null, 2) + "\n");
console.log(`${fields.length} fields, ${PATTERNS.length} patterns -> ${path.relative(root, out)}`);
