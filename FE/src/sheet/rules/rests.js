// The last rest (the hidden field `_rest`), so it can be taken back, and what the player means by
// their Hit Dice: { dice: "left" | "used", last: { at, kind, changes: { field: [before, after] } } }.

import { restCompanion } from "./companionList.js";
import { setUsed } from "./counters.js";
import { DEATH_SAVES } from "../state/hp.js";

const FIELD = "_rest";
// what belongs together returns together, or not at all
const TOGETHER = [["_conditions", "_exh"], ["currentHitPoints", "_hpMaxMod", ...DEATH_SAVES]];

export const REST_LABELS = {
  currentHitPoints: "HP",
  temporaryHitPoints: "Temporary HP",
  hitDice: "Hit Dice",
  _hpMaxMod: "Max HP modifier",
  _used: "Resources",
  _companions: "Companions",
  _conditions: "Exhaustion",
  _exh: "Exhaustion",
  _conc: "Concentration",
  _wildShape: "Wild Shape",
};
export const restLabel = (field) =>
  REST_LABELS[field] || (field.startsWith("deathSaves") ? "Death Saves" : `Použité sloty level ${/\d/.exec(field)?.[0] ?? ""}`.trim());

const str = (v) => String(v ?? "");
const isPair = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === "string");
const object = (v) => Boolean(v && typeof v === "object" && !Array.isArray(v));
const isEntry = (e) => object(e) && typeof e.at === "string" && ["short", "long"].includes(e.kind) && object(e.changes) && Object.values(e.changes).every(isPair);

export function readRest(values) {
  let stored = null;
  try {
    stored = JSON.parse(values[FIELD]);
  } catch {
    // none yet
  }
  return { dice: ["left", "used"].includes(stored?.dice) ? stored.dice : null, last: isEntry(stored?.last) ? stored.last : null };
}

const written = ({ dice, last }) => (dice || last ? JSON.stringify({ ...(dice && { dice }), ...(last && { last }) }) : "");

// the answer to what Hit Dice mean, asked once
export const rememberDice = (dice) => (values) => {
  const now = readRest(values);
  return now.dice === dice ? {} : { [FIELD]: written({ ...now, dice }) };
};

// what the ticked lines store, as { field: new text }
function storedBy(values, lines) {
  const next = {};
  const now = (field) => next[field] ?? str(values[field]);
  for (const line of lines.filter((l) => l.ticked)) {
    if (line.used) next._used = setUsed(...line.used)(now("_used"));
    else if (line.companion) next._companions = restCompanion(line.companion)(now("_companions"));
    else Object.assign(next, line.fields || { [line.field]: line.after });
  }
  return Object.fromEntries(Object.entries(next).filter(([field, text]) => text !== str(values[field])));
}

// The rest as a change for `state.change`. {} when something it touches isn't as the player saw it
// (`shown`), or when this very rest (`at`) is stored already; restDone tells which.
export const restChange = (shown, lines, { at, kind, dice }) => {
  const next = storedBy(shown, lines);
  return (values) => {
    if (restDone(values, at) || Object.keys(next).some((field) => str(values[field]) !== str(shown[field]))) return {};
    const changes = Object.fromEntries(Object.entries(next).map(([field, text]) => [field, [str(values[field]), text]]));
    return { ...next, [FIELD]: written({ dice, last: { at, kind, changes } }) };
  };
};

export const restDone = (values, at) => readRest(values).last?.at === at;

// the names of what changed under the window
export const changedLabels = (shown, values, lines) => [
  ...new Set(Object.keys(storedBy(shown, lines)).filter((field) => str(values[field]) !== str(shown[field])).map(restLabel)),
];

// What "Vrátit" does: a field changed since the rest stays as it is.
export function undoRest(values) {
  const { dice, last } = readRest(values);
  if (!last) return null;
  const same = (field) => str(values[field]).trim() === last.changes[field][1].trim();
  const comesBack = (field) => (TOGETHER.find((group) => group.includes(field)) || [field]).every((f) => !(f in last.changes) || same(f));
  const back = [];
  const stays = [];
  for (const [field, [to]] of Object.entries(last.changes)) (comesBack(field) ? back : stays).push({ field, from: str(values[field]), to });
  const change = (now) => {
    if (!restDone(now, last.at) || back.some(({ field, from }) => str(now[field]) !== from)) return {};
    return { ...Object.fromEntries(back.map(({ field, to }) => [field, to])), [FIELD]: written({ dice, last: null }) };
  };
  return { entry: last, back, stays, change };
}
