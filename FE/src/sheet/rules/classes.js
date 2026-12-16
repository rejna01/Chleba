// The character's classes as entries of the rules data (the hidden field `_classes`).
// The text in `classAndLevel` stays the truth, because the old sheet and the DM Screen read it:
// a stored pick applies only while the text names the same classes, and levels come from the text.

import { splitClass } from "../classLevel.js";
import { tickedBooks } from "./books.js";
import { numberIn } from "../values.js";

export const MAX_LEVEL = 20;

const str = (v) => (v == null ? "" : String(v)).trim();
const plain = (s) => str(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const same = (a, b) => plain(a) === plain(b);
const validLevel = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_LEVEL;

// "Ranger & 10", "Paladin 1 / Warlock 2", "Barbarian 1 Thief 10", "Paladin"; null when not readable
export function readClassText(text) {
  const t = str(text);
  const one = splitClass(t);
  if (one) return one.cls ? [{ name: one.cls, level: Number(one.level) }] : null;
  if (t && !/\d/.test(t)) return [{ name: t, level: null }];
  const parts = [...t.matchAll(/([^\d/]+?)\s*(\d{1,2})(?!\d)\s*(?:\/|(?=\s*[^\d\s/])|$)\s*/g)];
  if (parts.length < 2 || parts.map((m) => m[0]).join("") !== t) return null;
  return parts.map((m) => ({ name: m[1].replace(/^[\s,&+]+|[\s,&+]+$/g, ""), level: Number(m[2]) }));
}

export const classText = (picked) => picked.map((c) => `${c.name} ${c.level}`).join(" / ");

const textOrNone = (v) => v == null || typeof v === "string";
const isPick = (c) =>
  Boolean(c && typeof c.name === "string" && typeof c.source === "string" && validLevel(c.level)) &&
  textOrNone(c.sub) &&
  textOrNone(c.subSource);

function storedClasses(values) {
  try {
    const list = JSON.parse(values._classes);
    return Array.isArray(list) && list.length && list.every(isPick) ? list : null;
  } catch {
    return null;
  }
}

export function currentClasses(values) {
  const stored = storedClasses(values);
  const written = readClassText(values.classAndLevel);
  if (!stored || written?.length !== stored.length) return null;
  const rest = [...stored];
  const now = written.map((w) => {
    const at = rest.findIndex((c) => same(c.name, w.name));
    if (at < 0) return null;
    const [c] = rest.splice(at, 1);
    return { ...c, level: w.level ?? c.level };
  });
  return now.every(Boolean) ? now : null;
}

// The character's level, or their level in one class; null when it can't be told for sure.
export function characterLevel(values, className) {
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

export const matches = (name, search) => plain(name).includes(plain(search));
const words = (text) => ` ${plain(text).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const hasWord = (text, word) => words(text).includes(words(word));

// What the player wrote by hand, found in the rules data. One class only: more are for the player.
export function suggestClass(values, index) {
  if (currentClasses(values)) return null;
  const written = readClassText(values.classAndLevel);
  if (written?.length !== 1) return null;
  const level = written[0].level ?? Number(str(values.level));
  if (!validLevel(level)) return null;

  const text = written[0].name;
  const ticked = tickedBooks(values, index);
  const named = index.classes.filter((c) => hasWord(text, c.name));
  const inTicked = named.filter((c) => ticked.has(c.source));
  const found = inTicked.length ? inTicked : named;
  if (new Set(found.map((c) => c.name)).size !== 1) return null;

  const year = new Map(index.books.map((b) => [b.code, b.year || 0]));
  const best = (list, score) => [...list].sort((a, b) => score(b) - score(a))[0];
  const cls = best(found, (c) => (c.edition === "2024" ? 2 : 0) + (c.source === "XPHB" ? 1 : 0));

  const rest = words(text).replace(words(cls.name), " ").trim();
  const said = `${rest} / ${str(values.subclass)}`;
  const full = cls.subclasses.filter((s) => hasWord(said, s.name));
  const subs = full.length ? full : cls.subclasses.filter((s) => hasWord(said, s.short));
  const sub = best(subs, (s) => (ticked.has(s.source) ? 10000 : 0) + (s.source === cls.source ? 5000 : 0) + (year.get(s.source) || 0));
  // "Blood Hunter" is homebrew, not the Hunter from a book the player doesn't use
  if (!inTicked.length && rest && !cls.subclasses.some((s) => hasWord(rest, s.name) || hasWord(rest, s.short))) return null;
  return { name: cls.name, source: cls.source, sub: sub?.name ?? null, subSource: sub?.source ?? null, level };
}

const subText = (picked) => picked.map((c) => c.sub).filter(Boolean).join(" / ");

// What "Uložit" writes, in the order it is written (see saveAll).
export function pickSaves(values, picked) {
  if (!picked.length) return values._classes ? { _classes: "" } : {};
  const typed = str(values.subclass);
  const fromLastPick = typed && typed === subText(storedClasses(values) || []);
  const subclass = subText(picked) || (fromLastPick ? "" : values.subclass ?? ""); // a typed one stays
  const next = { subclass, classAndLevel: classText(picked), level: "", _classes: JSON.stringify(picked) };
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== (values[k] ?? "")));
}

// One after another: if saving stops halfway, a subclass is never gone from the class text
// before it is stored in its own field. `store(id, value)` resolves to whether it was stored.
export async function saveAll(saves, store) {
  for (const [id, value] of Object.entries(saves)) if (!(await store(id, value))) return false;
  return true;
}

function options(list, ticked, search) {
  const matching = list.filter((x) => matches(x.name, search));
  const shown = matching.filter((x) => ticked.has(x.source));
  return { shown, hidden: matching.length - shown.length };
}

export function classOptions(index, ticked, search) {
  const { shown, hidden } = options(index.classes, ticked, search);
  const order = (a, b) => a.name.localeCompare(b.name) || (b.edition || "").localeCompare(a.edition || "");
  return { classes: shown.sort(order), hidden };
}

export function subclassOptions(cls, ticked, search) {
  const { shown, hidden } = options(cls.subclasses, ticked, search);
  return { subclasses: shown, hidden };
}

// The level a newly picked class starts at: the one already written for it, else 1.
export function startLevel(values, name, picked) {
  const written = (readClassText(values.classAndLevel) || []).find((w) => same(w.name, name));
  if (written?.level) return validLevel(written.level) ? written.level : 1;
  if (picked.length) return 1;
  // the first class: any single number in the text ("Druid, 9 LEVEL UP"), or the level field
  const numbers = str(values.classAndLevel).match(/\d+/g) || [];
  const level = Number(numbers.length ? numbers[0] : str(values.level));
  return numbers.length < 2 && validLevel(level) ? level : 1;
}

// Whether the 2014 rules apply: every class the data knows is of that edition (`details` of the
// picked classes, see useClassDetails).
export function isOld2014(details) {
  const known = details.filter((d) => d?.edition);
  return known.length > 0 && known.every((d) => d.edition === "2014");
}
