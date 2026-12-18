// Spells as links in texts (see matchEntities.js).

const escaped = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const matcherOf = (spell) => ({ type: "spell", entity: spell, name: spell.name, regex: new RegExp(`\\b${escaped(spell.name)}(?!\\w)`, "gi") });

// `basic`: matchers of the 2024 spells the journal has with their texts; `book` from spellBook.
// rows: for spell rows, every spell in the edition of the character. texts: what to add for other
// texts, without single words ("Charge"), which mean something else there.
export function spellMatchers(basic, book) {
  const known = new Map(basic.map((m) => [m.name, m]));
  const spells = [...new Set(book.values())];
  const all = spells.map((s) => (s.source === "XPHB" && known.get(s.name)) || matcherOf(s));
  return {
    rows: all.sort((a, b) => b.name.length - a.name.length),
    texts: spells.filter((s) => !known.has(s.name) && s.name.includes(" ")).map(matcherOf),
  };
}
