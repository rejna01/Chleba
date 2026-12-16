// The character's feats (the hidden field `_feats`): [{ id, name, source, level, note }].
// No `source` means the player's own feat. Changes are functions of the stored text, so they
// can run again on what another device saved (see saveCompared.js).

import { MAX_LEVEL } from "./classes.js";

function parse(raw) {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

const text = (v) => typeof v === "string" && Boolean(v.trim());
const validLevel = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_LEVEL;

export function readFeats(raw) {
  const seen = new Set();
  return (parse(raw) || [])
    .filter((f) => f && text(f.id) && text(f.name) && !seen.has(f.id) && seen.add(f.id))
    .map(({ id, name, source, level, note }) => ({
      id,
      name,
      ...(text(source) ? { source } : {}),
      ...(validLevel(level) ? { level } : {}),
      ...(text(note) ? { note } : {}),
    }));
}

// `change` gets the stored list and returns the new one, or the same one for no change
const changing = (change) => (raw) => {
  const list = parse(raw);
  const next = change(list || []);
  return next === list || (!list && !next.length) ? raw ?? "" : JSON.stringify(next);
};

export const addFeat = (feat) => changing((list) => (list.some((f) => f?.id === feat.id) ? list : [...list, feat]));

export const removeFeat = (id) => changing((list) => (list.some((f) => f?.id === id) ? list.filter((f) => f?.id !== id) : list));

// `part`: { level, note }, only what changed; an empty one is removed
export const editFeat = (id, part) =>
  changing((list) => {
    if (!list.some((f) => f?.id === id)) return list;
    const filled = (f) => Object.fromEntries(Object.entries({ ...f, ...part }).filter(([, v]) => v != null && v !== ""));
    return list.map((f) => (f?.id === id ? filled(f) : f));
  });
