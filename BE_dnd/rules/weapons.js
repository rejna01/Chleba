// Ordinary weapons with the texts of their properties and masteries, of both editions.

const { EDITIONS } = require("./prepare");

const TYPES = { B: "Bludgeoning", P: "Piercing", S: "Slashing", R: "Radiant", N: "Necrotic", F: "Fire", C: "Cold", L: "Lightning", A: "Acid", I: "Poison", T: "Thunder", O: "Force", Y: "Psychic" };
const BOOKS_2024 = new Set(["XPHB", "XDMG"]);

const nameOf = (ref) => String(ref?.uid ?? ref).split("|");
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function prepareWeapons({ baseitem = [], itemProperty = [], itemMastery = [] }) {
  const codes = new Map(); // code -> name, the same in every book
  const properties = { 2014: {}, 2024: {} };
  for (const p of itemProperty) {
    const part = p.entries?.[0];
    const name = capital(p.name || part?.name || "");
    if (!name) continue;
    codes.set(p.abbreviation, name);
    if (part) properties[BOOKS_2024.has(p.source) ? 2024 : 2014][name] ??= part.entries || p.entries;
  }
  const weapons = baseitem
    .filter((w) => w.weapon)
    .map((w) => ({
      name: w.name,
      source: w.source,
      edition: EDITIONS[w.edition] || "2014", // only older adventures don't say it
      ranged: nameOf(w.type)[0] === "R",
      simple: w.weaponCategory === "simple",
      dice: w.dmg1 || null,
      ...(w.dmg2 && { twoHanded: w.dmg2 }),
      type: TYPES[w.dmgType] || null,
      properties: (w.property || []).flatMap((p) => codes.get(nameOf(p)[0]) || []),
      ...(w.range && { range: w.range }),
      ...(w.mastery?.length && { mastery: nameOf(w.mastery[0])[0] }),
      ...(w.entries && { entries: w.entries }),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
  const masteries = Object.fromEntries(itemMastery.map((m) => [m.name, m.entries || []]));
  return { weapons, properties, masteries };
}

module.exports = { prepareWeapons, TYPES };
