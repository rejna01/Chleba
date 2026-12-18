// Spells of all books: a list without texts for recognising and searching, and the texts by book.

const KEPT = ["name", "source", "level", "school", "time", "range", "components", "duration", "alias", "savingThrow", "spellAttack", "scalingLevelDice", "meta"];
const NEW_RULES = "2024-09"; // when the 2024 Player's Handbook came out

const DAMAGE = /\{@damage ([^}|]*)[^}]*\}([^.]*)/;
const TYPE = /^ (acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder) damage/i;

// The first damage in the text: { dice, plus?, type?, modifier? }. `type` is missing when the player
// chooses it; `modifier` says the spellcasting one is added. Null when the dice aren't simple.
function damageOf(spell) {
  const kinds = spell.damageInflict ?? [];
  const [, amount, after] = DAMAGE.exec(JSON.stringify(spell.entries ?? "")) || [];
  const [, dice, plus] = /^(\d+d\d+)(?:\s*\+\s*(\d+))?$/.exec(amount ?? "") || [];
  if (!dice || !kinds.length) return null;
  const type = kinds.length === 1 ? kinds[0] : TYPE.exec(after)?.[1].toLowerCase();
  const modifier = /^[^{]*(\+|plus) your spellcasting ability modifier/.test(after);
  return { dice, ...(plus && { plus: Number(plus) }), ...(type && { type }), ...(modifier && { modifier }) };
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
