// Spells of all books: a list without texts for recognising and searching, and the texts by book.

const KEPT = ["name", "source", "level", "school", "time", "range", "components", "duration", "alias", "savingThrow", "spellAttack", "scalingLevelDice", "meta"];
const NEW_RULES = "2024-09"; // when the 2024 Player's Handbook came out

function damageOf(spell) {
  const [, dice, after] = /\{@damage (\d+d\d+)[^}]*\}([^.]*)/.exec(JSON.stringify(spell.entries ?? "")) || [];
  if (!dice || !spell.damageInflict?.length) return null;
  const modifier = /^[^{]*(\+|plus) your spellcasting ability modifier/.test(after);
  return { dice, type: spell.damageInflict[0], ...(modifier && { modifier }) };
}

function prepareSpells({ files, sources, books = {}, adventures = {} }) {
  const published = new Map([...(books.book || []), ...(adventures.adventure || [])].map((b) => [b.source || b.id, b.published || ""]));
  const list = [];
  const texts = new Map(); // book -> { name: the whole spell }
  for (const spell of files.flatMap((f) => f.spell || [])) {
    const { name, source } = spell;
    const of = sources[source]?.[name] || {};
    const more = {
      edition: (published.get(source) || "") >= NEW_RULES ? "2024" : "2014",
      classes: [...new Set([...(of.class || []), ...(of.classVariant || [])].map((c) => c.name))].sort(),
    };
    const damage = damageOf(spell);
    list.push({ ...Object.fromEntries(KEPT.filter((k) => spell[k] !== undefined).map((k) => [k, spell[k]])), ...more, ...(damage && { damage }) });
    if (!texts.has(source)) texts.set(source, {});
    texts.get(source)[name] = { ...spell, ...more };
  }
  list.sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
  return { list, texts };
}

module.exports = { prepareSpells };
