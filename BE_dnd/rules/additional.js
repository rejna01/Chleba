// Names of spells in the dataset's `additionalSpells`: what a class, subclass or feat gives for sure.
// Cantrips ("glow#c") and choices aren't there, and neither are sets with a name: those are a choice.

const GIVEN = ["prepared", "known", "innate"];

function namesIn(x) {
  if (typeof x === "string") return x.includes("#") ? [] : [x.split("|")[0].toLowerCase()];
  if (Array.isArray(x)) return x.flatMap(namesIn);
  return x && typeof x === "object" && !("choose" in x) ? Object.values(x).flatMap(namesIn) : [];
}

const sets = (additional) => (additional || []).filter((s) => !s.name).flatMap((s) => GIVEN.map((kind) => s[kind]).filter(Boolean));

const spellsByName = (additional) => [...new Set(namesIn(sets(additional)))];

// [{ level, name }] by the level of the class
const spellsByLevel = (additional) =>
  sets(additional)
    .flatMap((set) => Object.entries(set).filter(([level]) => /^\d+$/.test(level)).flatMap(([level, given]) => namesIn(given).map((name) => ({ level: Number(level), name }))))
    .sort((a, b) => a.level - b.level);

module.exports = { spellsByName, spellsByLevel };
