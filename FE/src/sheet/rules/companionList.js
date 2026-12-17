// The character's companions (the hidden field `_companions`):
// [{ id, name, source, label, hp, tempHp, choice, spellLevel, typed: { ac, hp }, own }].
// `hp` is there only when it differs from full, so a companion at full HP stays full when its
// maximum grows. `own` is a statblock typed by hand. Changes are functions of the stored text, so
// they can run again on what another device saved (see saveCompared.js).

import { newId } from "./newId.js";

const MOST = 9999;

function parse(raw) {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

const text = (v) => typeof v === "string" && Boolean(v.trim());
const object = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
const whole = (n, least) => Number.isInteger(n) && n >= least && n <= MOST;
const onlyTexts = (o) => Object.fromEntries(Object.entries(object(o) || {}).filter(([, v]) => typeof v === "string"));

function read({ id, name, source, label, hp, tempHp, choice, spellLevel, typed, own }) {
  const numbers = Object.fromEntries(Object.entries(object(typed) || {}).filter(([k, n]) => (k === "ac" || k === "hp") && whole(n, 1)));
  return {
    id,
    name,
    ...(text(source) && { source }),
    ...(text(label) && { label }),
    ...(whole(hp, 0) && { hp }),
    ...(whole(tempHp, 1) && { tempHp }),
    ...(text(choice) && { choice }),
    ...(whole(spellLevel, 1) && spellLevel <= 9 && { spellLevel }),
    ...(Object.keys(numbers).length && { typed: numbers }),
    ...(object(own) && { own: { ...onlyTexts(own), scores: onlyTexts(own.scores) } }),
  };
}

export function readCompanions(raw) {
  const seen = new Set();
  return (parse(raw) || [])
    .filter((c) => c && text(c.id) && text(c.name) && !seen.has(c.id) && seen.add(c.id))
    .map(read);
}

// the HP to show; null when neither it nor the maximum is known
export const hpNow = ({ hp }, max) => (hp === undefined ? max : max === null ? hp : Math.min(hp, max));

// `change` gets the stored list and returns the new one, or the same one for no change
const changing = (change) => (raw) => {
  const list = parse(raw);
  const next = change(list || []);
  return next === list || (!list && !next.length) ? raw ?? "" : JSON.stringify(next);
};

export const addCompanion = (companion) => changing((list) => (list.some((c) => c?.id === companion.id) ? list : [...list, companion]));

export const removeCompanion = (id) => changing((list) => (list.some((c) => c?.id === id) ? list.filter((c) => c?.id !== id) : list));

const isEmpty = (v) => v == null || v === "" || (object(v) && !Object.keys(v).length);

// `change` gets the companion and returns only what is different; an empty value is removed
const one = (id, change) =>
  changing((list) =>
    list.some((c) => c?.id === id)
      ? list.map((c) => (c?.id === id ? Object.fromEntries(Object.entries({ ...c, ...change(c) }).filter(([, v]) => !isEmpty(v))) : c))
      : list,
  );

// an emptied field is removed, one that isn't mentioned stays as it is stored
const merged = (before, part) => Object.fromEntries(Object.entries({ ...object(before), ...part }).filter(([, v]) => !isEmpty(v)));

export const editCompanion = (id, part) =>
  one(id, (c) => ({
    ...part,
    ...(part.typed && { typed: merged(c.typed, part.typed) }),
    ...(part.own && { own: { ...merged(c.own, part.own), scores: merged(object(c.own)?.scores, part.own.scores) } }),
  }));

// Only what is different: the rest may have been changed on another device meanwhile.
export const changedParts = (before, after) =>
  Object.fromEntries(
    [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => (before[k] ?? "") !== (after[k] ?? "")).map((k) => [k, after[k] ?? ""]),
  );

const stored = (hp, max) => ({ hp: max !== null && hp >= max ? null : Math.min(MOST, Math.max(0, hp)) });

// A change by some amount is sent again when the answer to it was lost; `done` (the last changes
// that are in) makes it count once.
const MARKS = 10;
const once = (id, change) => {
  const mark = newId();
  return one(id, (c) => {
    const done = Array.isArray(c.done) ? c.done : [];
    return done.includes(mark) ? {} : { ...change(c), done: [...done, mark].slice(-MARKS) };
  });
};

// Nothing to subtract from: the player has to write the HP first.
export const damage = (id, n, max) =>
  once(id, (c) => {
    const now = hpNow(read(c), max);
    if (now === null) return {};
    const temp = read(c).tempHp || 0;
    return { tempHp: Math.max(0, temp - n) || null, ...stored(now - Math.max(0, n - temp), max) };
  });

export const heal = (id, n, max) =>
  once(id, (c) => {
    const now = hpNow(read(c), max);
    return now === null ? {} : stored(now + n, max);
  });

export const setHp = (id, n, max) => one(id, () => stored(n, max));
export const setTempHp = (id, n) => one(id, () => ({ tempHp: Math.min(MOST, n) || null }));

// after a long rest: what isn't stored is full
export const restCompanion = (id) => one(id, () => ({ hp: null, tempHp: null }));
