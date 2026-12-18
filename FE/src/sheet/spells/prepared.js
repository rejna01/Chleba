// How many spells are prepared, how many the classes allow, and which are always prepared and why.

import { ABILITIES } from "../abilities.js";
import { characterLevel } from "../rules/classes.js";
import { characterNumbers } from "../rules/formulas.js";
import { isChecked } from "../values.js";
import { recogniseSpell, spellKey } from "./names.js";
import { readSpells } from "./rows.js";

const ROW = /^spellLevel([1-9])Spells(\d+)$/;

// names in the dataset's `additionalSpells`, without cantrips ("glow#c") and choices
function namesIn(x) {
  if (typeof x === "string") return x.includes("#") ? [] : [x.split("|")[0].toLowerCase()];
  if (Array.isArray(x)) return x.flatMap(namesIn);
  return x && typeof x === "object" && !("choose" in x) ? Object.values(x).flatMap(namesIn) : [];
}

// { from, names }: what the written species gives; "Drow" is a part of Elf
export function speciesSpells(text, races, level) {
  const hasWords = (name) => ` ${spellKey(text)} `.includes(` ${spellKey(name)} `);
  const found = races
    .flatMap((r) => (r.additionalSpells || []).map((set) => ({ set, from: set.name || r.name })))
    .filter(({ from }) => hasWords(from))
    .sort((a, b) => b.from.length - a.from.length)[0];
  if (!found || !level) return { from: "", names: [] };
  const given = [found.set.known, found.set.innate, found.set.prepared].flatMap((g) => Object.entries(g || {}));
  return { from: found.from, names: given.filter(([from]) => !(Number(from) > level)).flatMap(([, g]) => namesIn(g)) };
}

// key of a spell -> why it is always prepared
function alwaysPrepared({ values, picks, details, feats, index, races, resources }) {
  const why = new Map();
  const give = (names, from) => names.forEach((n) => why.has(spellKey(n)) || why.set(spellKey(n), from));
  picks.forEach((pick, i) => {
    for (const part of [details[i], details[i]?.subclass])
      give((part?.always || []).filter((a) => a.level <= pick.level).map((a) => a.name), part?.name);
  });
  const species = speciesSpells(values.race, races, characterLevel(values));
  give(species.names, species.from);
  for (const feat of feats) give(index?.feats?.find((f) => f.name === feat.name && f.source === feat.source)?.always || [], feat.name);
  give(resources.filter((r) => r.own && r.spell).map((r) => r.spell), "zdarma");
  return why;
}

// one class or subclass: a number, 0 when it doesn't cast, null when it casts and the number isn't known
function allowed(part, level, modifier) {
  const casts = Boolean(part.slots?.[level - 1]?.some((n) => n > 0) || part.pact);
  const { prepared } = part;
  if (Array.isArray(prepared)) return prepared[level - 1] ?? null;
  if (!casts) return 0;
  if (!prepared) return null;
  const mod = modifier(ABILITIES.find((a) => a.id.startsWith(prepared.ability))?.id);
  return mod === null ? null : Math.max(1, (prepared.half ? Math.floor(level / 2) : level) + mod);
}

// { counted: [name], always: [{ name, from }], limit }; null when the classes give no number
export function preparedCount(p) {
  const { values, book, picks, details } = p;
  if (!picks.length || !picks.every((_, i) => details[i] && typeof details[i] === "object")) return null;
  const { modifier } = characterNumbers(values);
  const parts = picks.flatMap((pick, i) => [details[i], details[i].subclass].filter(Boolean).map((part) => allowed(part, pick.level, modifier)));
  if (parts.includes(null)) return null;
  const limit = parts.reduce((a, b) => a + b, 0);
  if (!limit) return null;

  const why = alwaysPrepared(p);
  for (const [key, on] of Object.entries(readSpells(values._spells).always)) {
    if (!on) why.delete(key);
    else if (!why.has(key)) why.set(key, "označeno");
  }
  const ticked = new Map(); // key -> name, in the order of the sheet
  Object.keys(values)
    .flatMap((id) => {
      const row = ROW.exec(id);
      return row && isChecked(values[`${id}Prepared`]) && String(values[id] ?? "").trim() ? [{ id, level: Number(row[1]), n: Number(row[2]) }] : [];
    })
    .sort((a, b) => a.level - b.level || a.n - b.n)
    .forEach(({ id }) => {
      const name = recogniseSpell(values[id], book)?.name ?? String(values[id]).trim();
      const key = spellKey(name) || name;
      if (!ticked.has(key)) ticked.set(key, name);
    });
  return {
    counted: [...ticked].filter(([key]) => !why.has(key)).map(([, name]) => name),
    always: [...ticked].filter(([key]) => why.has(key)).map(([key, name]) => ({ name, from: why.get(key) })),
    limit,
  };
}

// Why this one spell is always prepared by the rules, "" when it isn't; without the player's own choice.
export const alwaysBy = (name, p) => alwaysPrepared(p).get(spellKey(name)) ?? "";
