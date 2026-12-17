// Items a character is attuned to: how many are allowed, what the rules say to each and which ones
// named in the player's own texts could be added. It only reads and informs.

import { readChoices } from "./features.js";

export const ROWS = [1, 2, 3, 4, 5, 6].map((n) => `attunement${n}`);
const LEAST = 3;
const AMOUNTS = { four: 4, five: 5, six: 6 };
const BOOKS_2024 = new Set(["XPHB", "XDMG", "XMM"]);

const filled = (v) => typeof v === "string" && /[\p{L}\p{N}]/u.test(v);
const plain = (text) => text.replace(/\{@\w+ ([^|{}]+)[^{}]*\}/g, "$1").replace(/\.$/, "");

// the texts of the class features the character already has
const features = (picks, details) =>
  picks.flatMap((pick, i) => {
    const detail = details[i];
    if (!detail || typeof detail !== "object") return [];
    return [...(detail.features || []), ...(detail.subclass?.features || [])].filter((f) => f.level <= pick.level).map((f) => JSON.stringify(f.entries ?? []));
  });

export const maxAttuned = (picks, details) =>
  Math.max(LEAST, ...features(picks, details).map((text) => AMOUNTS[/attune to up to (four|five|six) magic items/i.exec(text)?.[1].toLowerCase()] || 0));

export const ignoresClasses = (picks, details) => features(picks, details).some((text) => /ignore all class\b/i.test(text));

const WORD = /\+\d+|[\p{L}\p{N}]+(?:'\p{L}+)*/gu;
const wordsOf = (text) => [...text.replace(/’/g, "'").toLowerCase().matchAll(WORD)].map((m) => ({ word: m[0], start: m.index, end: m.index + m[0].length }));
const keyOf = (text) => wordsOf(text).map((w) => w.word).join(" ");

// Names -> their items from all books. A name without its "+1" stands for all of them.
const indexes = new WeakMap();
function indexOf(items) {
  let index = indexes.get(items);
  if (index) return index;
  const named = new Map(); // key -> { name, items }
  const loose = new Map();
  const put = (map, name, item) => {
    const key = keyOf(name);
    if (!map.has(key)) map.set(key, { key, name, items: [] });
    map.get(key).items.push(item);
  };
  for (const item of items) {
    if (!item?.name) continue;
    put(named, item.name, item);
    if (/^\+\d+ /.test(item.name)) put(loose, item.name.replace(/^\+\d+ /, ""), item);
  }
  index = new Map(); // first word -> the names starting with it, the longest first
  for (const entry of new Map([...loose, ...named]).values()) {
    const words = entry.key.split(" ");
    index.set(words[0], [...(index.get(words[0]) || []), { ...entry, words }]);
  }
  for (const list of index.values()) list.sort((a, b) => b.words.length - a.words.length);
  indexes.set(items, index);
  return index;
}

// A name of one word ("Wave") can be anything in a sentence: it counts only standing alone.
const EDGE = "[\\n,;•()\\[\\]:|]";
const BEFORE = new RegExp(`(?:^|${EDGE})[^\\p{L}\\p{N}\\n]*$`, "u");
const AFTER = new RegExp(`^(?:\\s*[x×]?\\s*\\d+)?[ \\t.*-]*(?:$|${EDGE})`, "u");

// the items named in a text, [{ key, name, items }]
export function itemsIn(text, items) {
  const index = indexOf(items);
  const words = wordsOf(text);
  const found = [];
  for (let i = 0; i < words.length; i++) {
    const entry = (index.get(words[i].word) || []).find(
      (e) =>
        e.words.every((w, j) => words[i + j]?.word === w) &&
        (e.words.length > 1 || (BEFORE.test(text.slice(0, words[i].start)) && AFTER.test(text.slice(words[i].end)))),
    );
    if (!entry) continue;
    found.push(entry);
    i += entry.words.length - 1;
  }
  return found;
}

// The same name can need attunement in one edition only: the character's one counts.
function needed(entry, old2014) {
  const right = entry.items.filter((item) => BOOKS_2024.has(item.source) === !old2014);
  return (right.length ? right : entry.items).find((item) => item.reqAttune) || null;
}

// the item a row is about: one that needs attunement before another it also names
function rowItem(row, items, old2014) {
  const entries = itemsIn(row, items);
  return entries.find((entry) => needed(entry, old2014)) || entries[0];
}

// What to say beside each row, null for nothing. `classes`: names of the picked classes.
export function remarks(rows, { items, classes, ignores, old2014 }) {
  const before = new Set();
  return rows.map((row) => {
    if (!filled(row)) return null;
    const entry = rowItem(row, items, old2014);
    const key = entry?.key ?? keyOf(row);
    if (before.has(key)) return { text: "na dvě kopie se naladit nejde", warn: true };
    before.add(key);
    if (!entry) return null;
    const item = needed(entry, old2014);
    if (!item) return { text: "nepotřebuje attunement", warn: false };
    if (typeof item.reqAttune !== "string" || item.reqAttune === "optional") return null;
    const tags = item.reqAttuneTags || [];
    const only = tags.length > 0 && tags.every((t) => typeof t.class === "string") ? tags.map((t) => t.class.split("|")[0].toLowerCase()) : null;
    const wrong = Boolean(only) && !ignores && classes.length > 0 && !classes.some((c) => only.includes(c.toLowerCase()));
    return { text: plain(item.reqAttune), warn: wrong };
  });
}

export const attunedRows = (values) => ROWS.filter((id) => filled(values[id]));

// Names of items that need attunement in the player's texts and notes, without those in a row. `feats`:
// a name that is also a feat's ("Piercer") means the feat.
export function offered(values, { items, old2014, feats = [] }) {
  const featKeys = new Set(feats.map((feat) => keyOf(feat.name)));
  const attuned = new Set(attunedRows(values).map((id) => rowItem(values[id], items, old2014)?.key));
  const texts = Object.entries(values).flatMap(([id, v]) => (typeof v === "string" && !id.startsWith("_") && !ROWS.includes(id) ? [v] : []));
  const found = new Map();
  for (const text of [...texts, ...Object.values(readChoices(values))])
    for (const entry of itemsIn(text, items)) {
      const item = needed(entry, old2014);
      if (item && item.reqAttune !== "optional" && !attuned.has(entry.key) && !featKeys.has(entry.key)) found.set(entry.key, entry.name);
    }
  return [...found.values()].sort((a, b) => a.localeCompare(b));
}

// Into the first empty one of the allowed rows; nothing is ever written over.
export const attune = (name, max) => (values) => {
  if (ROWS.some((id) => filled(values[id]) && keyOf(values[id]) === keyOf(name))) return {};
  const row = ROWS.slice(0, max).find((id) => !String(values[id] ?? "").trim());
  return row ? { [row]: name } : {};
};
