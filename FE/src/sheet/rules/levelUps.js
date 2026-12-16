// The last level ups (the hidden field `_levelUps`), so they can be taken back:
// [{ at, class, changes: { field: [before, after] }, feat, note }]. Feats and notes are lists other
// changes go to as well, so only the feat's id and the note ([id, text]) are kept for them.

import { readFeats, removeFeat } from "./featList.js";
import { readChoices, withNotes } from "./features.js";

const KEPT = 5;
const LISTS = new Set(["_feats", "_choices"]);
const CLASS = ["classAndLevel", "_classes", "subclass", "level"]; // belong together

const str = (v) => String(v ?? "");
const isPair = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === "string");
const isEntry = (e) =>
  Boolean(e && typeof e.at === "string" && typeof e.class === "string" && e.changes && typeof e.changes === "object") &&
  Object.values(e.changes).every(isPair);

function readLevelUps(values) {
  try {
    const list = JSON.parse(values._levelUps);
    return Array.isArray(list) ? list.filter(isEntry) : [];
  } catch {
    return [];
  }
}

export const lastLevelUp = (values) => readLevelUps(values).at(-1) ?? null;

const changeTo = (values, field, value) => ({ nameOfField: field, expected: str(values[field]), value });

// What "Level up" saves: the ticked lines and the entry to take them back.
export function levelUpChanges(values, lines, { at, title, feat }) {
  const ticked = lines.filter((l) => l.ticked && l.after !== str(values[l.field]));
  const note = ticked.find((l) => l.choice)?.choice;
  const entry = {
    at,
    class: title,
    changes: Object.fromEntries(ticked.filter((l) => !LISTS.has(l.field)).map((l) => [l.field, [str(values[l.field]), l.after]])),
    ...(feat && { feat }),
    ...(note && { note }),
  };
  const all = [...readLevelUps(values), entry].slice(-KEPT);
  return [...ticked.map((l) => changeTo(values, l.field, l.after)), changeTo(values, "_levelUps", JSON.stringify(all))];
}

// What "Vrátit" does: a field changed since the level up stays as it is.
export function undoPlan(values) {
  const entry = lastLevelUp(values);
  if (!entry) return null;
  const same = (field) => str(values[field]).trim() === entry.changes[field][1].trim();
  const classStays = "classAndLevel" in entry.changes && !same("classAndLevel");
  const back = [];
  const stays = [];
  for (const [field, [to]] of Object.entries(entry.changes)) {
    if (same(field) && !(classStays && CLASS.includes(field))) back.push({ field, from: str(values[field]), to });
    else if (!classStays || !CLASS.includes(field) || field === "classAndLevel") stays.push({ field, now: str(values[field]) });
  }
  const changes = back.map((b) => changeTo(values, b.field, b.to));
  if (entry.feat && readFeats(values._feats).some((f) => f.id === entry.feat)) {
    const left = removeFeat(entry.feat)(values._feats);
    changes.push(changeTo(values, "_feats", left === "[]" ? "" : left));
  }
  if (isPair(entry.note) && readChoices(values)[entry.note[0]] === entry.note[1]) {
    const left = withNotes(values._choices, { [entry.note[0]]: "" });
    changes.push(changeTo(values, "_choices", left === "{}" ? "" : left));
  }
  const rest = readLevelUps(values).slice(0, -1);
  changes.push(changeTo(values, "_levelUps", rest.length ? JSON.stringify(rest) : ""));
  return { entry, back, stays, changes };
}
