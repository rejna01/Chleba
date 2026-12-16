// Feats of the rules index: searching them, judging what they need, finding their names in the
// player's own texts. Those texts are only read.

import { ABILITIES } from "../abilities.js";
import { tickedBooks } from "./books.js";
import { currentClasses, matches, readClassText } from "./classes.js";
import { readChoices } from "./features.js";

const TEXTS = ["featuresAndTraits", "additionalFeaturesAndTraits", "feats"];
const LEVEL_UP = "ability score improvement"; // a feat in the 2024 data, but a class feature in texts

// "Fey Touched" and "Fey-Touched" are the same feat in two editions
const key = (name) => name.toLowerCase().replace(/’/g, "'").replace(/[\s-]+/g, " ").trim();
const textOf = (values) => TEXTS.map((id) => values[id] || "").join("\n").replace(/’/g, "'");
const allTextOf = (values) => [textOf(values), ...Object.values(readChoices(values))].join("\n");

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
  list.some((f) => `${key(f.name)} (`.startsWith(`${key(name)} (`)) || key(allTextOf(values)).includes(key(name));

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

const featsByName = (index) => {
  const known = new Map();
  for (const f of index.feats || []) known.set(key(f.name), [...(known.get(key(f.name)) || []), f]);
  known.delete(LEVEL_UP);
  return known;
};

// Names of feats in a text. Only with a capital letter: "healer" in a sentence isn't a feat.
// `anyCase`: one that starts a line counts as it is, for notes that hold just the choice.
function namesIn(text, known, anyCase = false) {
  if (!known.size || !text.trim()) return [];
  const pattern = [...known.keys()]
    .sort((a, b) => b.length - a.length) // a whole name, not a shorter one inside it
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll(" ", "[\\s-]+"))
    .join("|");
  const all = text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}]|'\\p{L})`, "giu"));
  const startsLine = (at) => !text.slice(text.lastIndexOf("\n", at - 1) + 1, at).trim();
  const names = [...all].filter((m) => m[0][0] !== m[0][0].toLowerCase() || (anyCase && startsLine(m.index))).map(([m]) => key(m));
  return [...new Set(names)].filter((name) => known.has(name));
}

// The most likely one of the feats with this name: from a ticked book, then 2024, then the newest.
function pickFeat(feats, values, index) {
  const ticked = tickedBooks(values, index);
  const year = new Map(index.books.map((b) => [b.code, b.year || 0]));
  const score = (f) => (ticked.has(f.source) ? 20000 : 0) + (f.edition === "2024" ? 10000 : 0) + (year.get(f.source) || 0);
  return [...feats].sort((a, b) => score(b) - score(a))[0];
}

// Feats the player wrote as their choice into the notes to class features they have now
// ("Ranger:2:Fighting Style": "Archery"), with the level they got them at.
export function foundInNotes(index, values, list) {
  const known = featsByName(index);
  const classes = currentClasses(values) || [];
  const found = new Map();
  for (const [id, note] of Object.entries(readChoices(values))) {
    const [, name, level] = /^([^:]+):(\d+):/.exec(id) || [];
    if (!classes.some((c) => c.name === name && c.level >= Number(level))) continue;
    for (const feat of namesIn(note.replace(/’/g, "'"), known, true))
      if (!found.has(feat) && !hasSameName(feat, list))
        found.set(feat, { ...pickFeat(known.get(feat), values, index), ...(classes.length === 1 ? { level: Number(level) } : {}) });
  }
  return [...found.values()];
}

// Feats the player wrote about anywhere and doesn't have in the list.
export function foundFeats(index, values, list) {
  const known = featsByName(index);
  const chosen = foundInNotes(index, values, list);
  const written = namesIn(textOf(values), known).filter((name) => !hasSameName(name, [...list, ...chosen]));
  return [...chosen, ...written.map((name) => pickFeat(known.get(name), values, index))];
}
