// The character's classes as entries of the rules data (the hidden field `_classes`).
// The text in `classAndLevel` stays the truth, because the old sheet and the DM Screen read it:
// a stored pick applies only while the text names the same classes, and levels come from the text.

import { splitClass } from "../classLevel.js";
import { tickedBooks } from "./books.js";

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
  return parts.map((m) => ({ name: m[1].trim(), level: Number(m[2]) }));
}

export const classText = (picked) => picked.map((c) => `${c.name} ${c.level}`).join(" / ");

const isPick = (c) => Boolean(c && typeof c.name === "string" && typeof c.source === "string" && validLevel(c.level));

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
  if (!stored.every((c, i) => same(c.name, written[i].name))) return null;
  return stored.map((c, i) => ({ ...c, level: written[i].level ?? c.level }));
}

export const matches = (name, search) => plain(name).includes(plain(search));
const hasWord = (text, word) => ` ${plain(text).replace(/[^\p{L}\p{N}]+/gu, " ")} `.includes(` ${plain(word)} `);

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

  const subText = `${text} / ${str(values.subclass)}`;
  const full = cls.subclasses.filter((s) => hasWord(subText, s.name));
  const subs = full.length ? full : cls.subclasses.filter((s) => hasWord(subText, s.short));
  const sub = best(subs, (s) => (ticked.has(s.source) ? 10000 : 0) + (s.source === cls.source ? 5000 : 0) + (year.get(s.source) || 0));
  return { name: cls.name, source: cls.source, sub: sub?.name ?? null, subSource: sub?.source ?? null, level };
}

export function pickSaves(values, picked) {
  if (!picked.length) return values._classes ? { _classes: "" } : {};
  const next = { _classes: JSON.stringify(picked), classAndLevel: classText(picked), level: "" };
  const subs = picked.map((c) => c.sub).filter(Boolean);
  if (subs.length) next.subclass = subs.join(" / "); // none picked: what the player typed stays
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== (values[k] ?? "")));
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
  const written = readClassText(values.classAndLevel) || [];
  const only = written.length === 1 && !picked.length ? written[0] : null; // "Beast Master 8" -> Ranger 8
  const found = written.find((w) => same(w.name, name)) || only;
  const level = found?.level ?? (only ? Number(str(values.level)) : 1);
  return validLevel(level) ? level : 1;
}
