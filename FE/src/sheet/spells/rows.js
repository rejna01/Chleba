// Spell rows: adding a spell, and the hidden field `_spells`: { always: { [key of a spell]: true or false } },
// what the player says about being always prepared against the automatic. The rest of it stays there.

import { isChecked } from "../values.js";
import { nameIn, recogniseSpell, spellKey } from "./names.js";

const FIELD = "_spells";
const TEXTS = ["", "CastingTime", "Range", "Notes"];
const DETAIL_MARKS = ["Concentration", "Ritual", "Material"];

const filled = (v) => Boolean(String(v ?? "").trim());
export const levelPrefix = (level) => (level ? `spellLevel${level}Spells` : "cantrips");

// the numbers of the rows of a level that have something stored, in any of their cells
const rowsOf = (values, prefix) => {
  const row = new RegExp(`^${prefix}(\\d+)[A-Za-z]*$`);
  return new Set(Object.keys(values).flatMap((field) => row.exec(field)?.[1] ?? []).map(Number));
};

const isFree = (values, id) => !TEXTS.some((c) => filled(values[id + c])) && !["Prepared", ...DETAIL_MARKS].some((c) => isChecked(values[id + c]));

export const hasSpell = (values, spell, book) => {
  const prefix = levelPrefix(spell.level);
  return [...rowsOf(values, prefix)].some((i) => {
    const text = values[prefix + i];
    return spellKey(text) === spellKey(spell.name) || recogniseSpell(text, book)?.name === spell.name;
  });
};

// Changes for useSheetState: (values) => { field: text }; nothing for a spell that is there already.
export const addSpell = (spell, book) => (values) => {
  if (hasSpell(values, spell, book)) return {};
  const prefix = levelPrefix(spell.level);
  let i = 1;
  while (!isFree(values, prefix + i)) i += 1;
  const id = prefix + i;
  // marks switched off for a spell that was here would hide the ones of this spell
  const old = DETAIL_MARKS.map((c) => id + c).filter((field) => filled(values[field]));
  return { [id]: spell.name, ...Object.fromEntries(old.map((field) => [field, ""])) };
};

const object = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
function stored(raw) {
  try {
    return object(JSON.parse(raw)) || {};
  } catch {
    return {};
  }
}

export const readSpells = (raw) => ({
  always: Object.fromEntries(Object.entries(object(stored(raw).always) || {}).filter(([, v]) => typeof v === "boolean")),
});

// `value`: true, false, or undefined for the automatic
export const setAlways = (name, value) => (values) => {
  const all = stored(values[FIELD]);
  const { [spellKey(name)]: before, ...others } = object(all.always) || {};
  if (before === value) return {};
  return { [FIELD]: JSON.stringify({ ...all, always: value === undefined ? others : { ...others, [spellKey(name)]: value } }) };
};

// The player's counter of free casts of the spell in a row; `spell`: the one recognised there.
export const freeCasts = (resources, text, spell) => {
  const keys = new Set([spellKey(spell?.name), spellKey(text), nameIn(text)].filter(Boolean));
  return resources.find((r) => r.own && r.spell && keys.has(spellKey(r.spell))) ?? null;
};
