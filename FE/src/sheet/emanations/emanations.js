// The emanations of a character: what runs always, what can be switched on, the spell being held and
// the player's own. The hidden field `_auras` is { on: [{ id, name, range }], own: [{ id, name,
// range, text }] }; `on` keeps the name and range for the DM Screen and for a feature that went with
// a level. What isn't understood stays there. Changes are (values) => { field: new text }, {} when
// there is nothing to change.

import { tickedBooks } from "../rules/books.js";
import { featureLevels } from "../rules/features.js";
import { foundFeats } from "../rules/feats.js";
import { ENDS_CONCENTRATION, readConcentration, readConditions } from "../state/conditions.js";
import { readHp } from "../state/hp.js";
import { numberIn } from "../values.js";
import { AURAS, SPELLS } from "./table.js";

const FIELD = "_auras";
const text = (v) => (typeof v === "string" ? v.trim() : "");
const list = (v) => (Array.isArray(v) ? v : []);

function storedAuras(values) {
  try {
    const stored = JSON.parse(values[FIELD]);
    return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
  } catch {
    return {};
  }
}
const readable = (entries) =>
  list(entries)
    .filter((a) => text(a?.id) && text(a.name))
    .filter((a, i, all) => all.findIndex((o) => o.id === a.id) === i);

export function readAuras(values) {
  const { on, own } = storedAuras(values);
  return {
    on: readable(on).map((a) => ({ id: a.id, name: text(a.name), range: text(a.range) })),
    own: readable(own).map((a) => ({ id: a.id, name: text(a.name), range: text(a.range), text: text(a.text) })),
  };
}

const withAuras = (values, part) => ({ [FIELD]: JSON.stringify({ ...storedAuras(values), ...part }) });
const without = (entries, id) => list(entries).filter((a) => a?.id !== id);

export const switchOn = ({ id, name, range, runs }) => (values) => {
  const { on, own } = readAuras(values);
  if (on.some((a) => a.id === id)) return {};
  if (runs === "own" && !own.some((a) => a.id === id)) return {}; // removed on another device
  return withAuras(values, { on: [...list(storedAuras(values).on), { id, name, range }] });
};
export const switchOff = (id) => (values) =>
  readAuras(values).on.some((a) => a.id === id) ? withAuras(values, { on: without(storedAuras(values).on, id) }) : {};

const typed = (part) => ({ name: text(part.name), range: text(part.range), text: text(part.text) });

export const addOwn = ({ id, ...part }) => (values) => {
  const aura = typed(part);
  if (!aura.name || readAuras(values).own.some((a) => a.id === id)) return {};
  return withAuras(values, { own: [...list(storedAuras(values).own), { id, ...aura }] });
};
export const changeOwn = (id, part) => (values) => {
  const aura = typed(part);
  const before = readAuras(values).own.find((a) => a.id === id);
  if (!aura.name || !before || Object.keys(aura).every((key) => aura[key] === before[key])) return {};
  const { on, own } = storedAuras(values);
  const changed = (entries, next) => list(entries).map((a) => (a?.id === id ? { ...a, ...next } : a));
  return withAuras(values, { on: changed(on, { name: aura.name, range: aura.range }), own: changed(own, aura) });
};
export const removeOwn = (id) => (values) => {
  if (!readAuras(values).own.some((a) => a.id === id)) return {};
  const { on, own } = storedAuras(values);
  return withAuras(values, { on: without(on, id), own: without(own, id) });
};

const feet = (n) => `${n} ft`;
const rangeAt = (steps, level) => feet(steps.findLast(([from]) => level >= from)[1]);

// why an aura doesn't work now
function stopOf(stops, values) {
  const ends = { incapacitated: ENDS_CONCENTRATION, unconscious: ["Unconscious"] }[stops];
  if (!ends) return null;
  return readConditions(values).find((c) => ends.includes(c.n))?.n ?? (readHp(values).hp === 0 ? "0 HP" : null);
}

function bonusOf(values) {
  const score = numberIn(values.charisma, 30);
  return score === null ? null : `+${Math.max(1, Math.floor((score - 10) / 2))} k saving throwům`;
}

// features and feats of the table the character has
function ofClass(detail, pick, ticked, table) {
  const found = featureLevels(detail, pick, ticked)
    .filter((l) => !l.ahead)
    .flatMap((l) => l.items)
    .flatMap((item) => {
      const { name, source } = item.ofSubclass ? detail.subclass : detail;
      const row = table.find((r) => r.of === name && r.name === item.name && (!r.books || r.books.includes(source)));
      return row ? [{ item, row }] : [];
    });
  const base = found.find(({ row }) => row.bonus);
  const parts = found.filter(({ row }) => row.runs === "part").map(({ item }) => ({ name: item.name, entries: item.entries }));
  return found
    .filter(({ row }) => row.runs !== "part")
    .map(({ item, row }) => {
      const steps = row.range === "protection" ? base?.row.range : row.range;
      return { id: item.id, name: item.name, range: steps ? rangeAt(steps, pick.level) : "", row, parts: row.bonus ? parts : [], entries: item.entries };
    });
}
const ofFeats = (feats, table) =>
  feats.flatMap((feat) => {
    const row = table.find((r) => r.of === "feat" && r.name === feat.name);
    return row ? [{ id: `feat:${feat.name}`, name: feat.name, range: rangeAt(row.range, 1), row, parts: [], feat }] : [];
  });

// An emanation, in the older books a radius around the caster, that lasts.
export function spellRange(spell) {
  const known = SPELLS.get(spell?.name);
  if (known !== undefined) return known ? feet(known) : "";
  const { type, distance } = spell?.range || {};
  const around = ["emanation", "radius"].includes(type) && distance?.type === "feet";
  return around && spell.duration?.some((d) => d.type !== "instant") ? feet(distance.amount) : "";
}

function heldSpell(values, spells) {
  const { on, spell: name } = readConcentration(values);
  const held = on && spells.find((s) => s.spell && s.name.toLowerCase() === name.trim().toLowerCase());
  const range = held && spellRange(held.spell);
  return range ? [{ id: "spell", name: held.name, range, runs: "spell", on: true, stopped: null, bonus: null, parts: [], spell: held.spell }] : [];
}

// `picks`, `details` and `index` as in useAutomatic (a detail may still be loading, or say what failed), `feats` the
// player's list, `spells` from spellsOnSheet. `stopped` is why one that is on doesn't work.
export function emanations({ values, picks, details, index, feats, spells }, table = AURAS) {
  const { on, own } = readAuras(values);
  const isOn = (id) => on.some((a) => a.id === id);
  const ticked = index ? tickedBooks(values, index) : null;
  const features = [
    ...picks.flatMap((pick, i) => (details[i]?.features ? ofClass(details[i], pick, ticked, table) : [])),
    ...ofFeats([...feats, ...(index ? foundFeats(index, values, feats) : [])], table),
  ]
    .filter((a, i, all) => all.findIndex((o) => o.id === a.id) === i)
    .map(({ row, ...aura }) => {
      const running = row.runs === "always" || isOn(aura.id);
      return { ...aura, runs: row.runs, on: running, stopped: running ? stopOf(row.stops, values) : null, bonus: row.bonus ? bonusOf(values) : null };
    });
  const plain = { stopped: null, bonus: null, parts: [] };
  const known = new Set([...features, ...own].map((a) => a.id));
  const left = on.filter((a) => !known.has(a.id)).map((a) => ({ ...a, ...plain, runs: "switch", on: true }));
  return [
    ...features.filter((a) => a.runs === "always"),
    ...heldSpell(values, spells),
    ...features.filter((a) => a.runs === "switch"),
    ...left,
    ...own.map((a) => ({ ...a, ...plain, runs: "own", on: isOn(a.id) })),
  ];
}

// [name, what it does] for the cheat sheet; a held spell has its line as the concentration
export const nowLines = (auras) =>
  auras
    .filter((a) => a.on && a.runs !== "spell")
    .map((a) => [
      `${a.name} ${a.range}`.trim(),
      a.stopped ? `neplatí: ${a.stopped}` : [a.bonus, ...a.parts.map((p) => p.name), a.text].filter(Boolean).join(" · ") || "zapnuto",
    ]);

// What was switched on, for the bar under the page tabs; "" when nothing. Those that always run
// would be there forever, and a held spell is there as the concentration.
export const barLine = (auras) =>
  auras
    .filter((a) => a.on && (a.runs === "switch" || a.runs === "own"))
    .map((a) => `◎ ${a.name} ${a.range}`.trim() + (a.stopped ? " (neplatí)" : ""))
    .join(" · ");
