// Feats of the rules index: searching them, judging what they need, finding their names in the
// player's own texts. Those texts are only read.

import { ABILITIES } from "../abilities.js";
import { tickedBooks } from "./books.js";
import { currentClasses, matches, readClassText } from "./classes.js";

const TEXTS = ["featuresAndTraits", "additionalFeaturesAndTraits", "feats"];
const LEVEL_UP = "ability score improvement"; // a feat in the 2024 data, but a class feature in texts

// "Fey Touched" and "Fey-Touched" are the same feat in two editions
const key = (name) => name.toLowerCase().replace(/’/g, "'").replace(/[\s-]+/g, " ").trim();
const textOf = (values) => TEXTS.map((id) => values[id] || "").join("\n").replace(/’/g, "'");

export function featOptions(index, ticked, search, category) {
  const matching = (index.feats || []).filter((f) => (!category || f.category === category) && matches(f.name, search));
  const feats = matching.filter((f) => ticked.has(f.source));
  const order = (a, b) => b.edition.localeCompare(a.edition) || a.name.localeCompare(b.name) || a.source.localeCompare(b.source);
  return { feats: feats.sort(order), hidden: matching.length - feats.length };
}

// "Level 4+, Strength 13 or Dexterity 13": what all alternatives start with is said once.
export function needsText(feat) {
  const all = (feat.needs || []).map((n) => n.text.split(", "));
  if (!all.length) return "";
  let shared = 0;
  while (all.length > 1 && all.every((parts) => shared < parts.length - 1 && parts[shared] === all[0][shared])) shared += 1;
  const rest = [...new Set(all.map((parts) => parts.slice(shared).join(", ")))].join(" or ");
  return [...all[0].slice(0, shared), rest].join(", ");
}

// null when it isn't clear which number is meant: "3 (16)"; a signed one is the modifier: "16 (+3)"
const numberIn = (text, max) => {
  if (String(text ?? "").match(/(?<![+\-−\d])\d+/g)?.length !== 1) return null;
  const n = Number(/^\s*(\d{1,2})(?!\d)/.exec(text ?? "")?.[1]);
  return n >= 1 && n <= max ? n : null;
};

// The character's level, or their level in one class; null when it can't be told for sure.
function levelOf(values, className) {
  const picked = currentClasses(values);
  const classes = picked || readClassText(values.classAndLevel) || [];
  const only = numberIn(values.level, 20); // the level box, when the class text has no number
  const levels = classes
    .filter((c) => !className || c.name.toLowerCase() === className.toLowerCase())
    .map((c) => c.level ?? (classes.length === 1 ? only : null));
  if (levels.includes(null)) return null;
  if (levels.length) return levels.reduce((a, b) => a + b, 0);
  if (className) return picked ? 0 : null;
  return only;
}

export const hasSameName = (name, list) => list.some((f) => key(f.name) === key(name));

// an own "Strike of the Giants (Fire Strike)" is that feat too
const hasFeat = (name, values, list) =>
  list.some((f) => `${key(f.name)} (`.startsWith(`${key(name)} (`)) || key(textOf(values)).includes(key(name));

const tooLow = (has, needed) => has !== null && has < needed;

function certainlyUnmet(need, values, list) {
  const scoreTooLow = ([id, score]) => tooLow(numberIn(values[ABILITIES.find((a) => a.id.startsWith(id))?.id], 30), score);
  return (
    (need.level && tooLow(levelOf(values, need.className), need.level)) ||
    need.abilities?.every((option) => Object.entries(option).some(scoreTooLow)) ||
    need.feats?.every((name) => !hasFeat(name, values, list))
  );
}

// What the character doesn't meet, in words; null when they do, or when it can't be judged.
export const unmet = (feat, values, list) =>
  feat.needs?.length && feat.needs.every((n) => certainlyUnmet(n, values, list)) ? needsText(feat) : null;

// Feats the player wrote about and doesn't have in the list. Only with a capital letter:
// "healer" in a sentence isn't a feat.
export function foundFeats(index, values, list) {
  const text = textOf(values);
  const known = new Map(); // name -> its feats
  for (const f of index.feats || []) known.set(key(f.name), [...(known.get(key(f.name)) || []), f]);
  if (!known.size || !text.trim()) return [];
  const pattern = [...known.keys()]
    .sort((a, b) => b.length - a.length) // a whole name, not a shorter one inside it
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll(" ", "[\\s-]+"))
    .join("|");
  const all = text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}]|'\\p{L})`, "giu"));
  const written = new Set([...all].map(([m]) => m).filter((m) => m[0] !== m[0].toLowerCase()).map(key));

  const ticked = tickedBooks(values, index);
  const year = new Map(index.books.map((b) => [b.code, b.year || 0]));
  const score = (f) => (ticked.has(f.source) ? 20000 : 0) + (f.edition === "2024" ? 10000 : 0) + (year.get(f.source) || 0);
  const have = new Set(list.map((f) => key(f.name)));
  return [...written]
    .filter((name) => known.has(name) && name !== LEVEL_UP && !have.has(name))
    .map((name) => [...known.get(name)].sort((a, b) => score(b) - score(a))[0]);
}
