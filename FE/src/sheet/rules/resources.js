// What the character can use a limited number of times: from the picked classes, the feats and
// the player's own counters. `_used` holds how much is used, `_counters` the player's counters
// and corrections of the calculated ones.

import { ABILITIES } from "../abilities.js";
import { tickedBooks } from "./books.js";
import { characterLevel } from "./classes.js";
import { numberIn } from "../values.js";

export const MOST = 999;
export const RESTS = { short: "Short Rest", long: "Long Rest", "one-short": "Short Rest: 1, Long Rest: vše", none: "Ručně" };

const text = (v) => typeof v === "string" && Boolean(v.trim());
export const validMax = (n) => Number.isInteger(n) && n >= 1 && n <= MOST;
const validRest = (r) => Object.hasOwn(RESTS, r);

function parse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function readUsed(raw) {
  const stored = parse(raw);
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
  return Object.fromEntries(Object.entries(stored).filter(([, n]) => Number.isInteger(n) && n > 0));
}

export function readCounters(raw) {
  const stored = parse(raw);
  const seen = new Set();
  return (Array.isArray(stored) ? stored : [])
    .filter((c) => c && text(c.id) && (text(c.of) || (text(c.name) && validMax(c.max))) && !seen.has(c.id) && seen.add(c.id))
    .map(({ id, of, name, max, rest, hidden, spell }) =>
      text(of)
        ? { id, of, ...(validMax(max) && { max }), ...(validRest(rest) && { rest }), ...(hidden === true && { hidden }) }
        : { id, name, max, rest: validRest(rest) ? rest : "none", ...(text(spell) && { spell }) },
    );
}

// { max } or { missing: what the player has to fill in first }; max 0 = not yet
function amount(max, level, total, values) {
  if (max.n) return { max: max.n };
  if (max.levels) return { max: max.levels[level - 1] < 0 ? Infinity : max.levels[level - 1] };
  if (max.perLevel) return { max: max.perLevel * level + (max.plus || 0) };
  if (max.prof) return total ? { max: max.prof * (2 + Math.floor((total - 1) / 4)) } : { missing: "Level" };
  const ability = ABILITIES.find((a) => a.id.startsWith(max.ability)).id;
  const score = numberIn(values[ability], 30);
  if (score === null) return { missing: ability.charAt(0).toUpperCase() + ability.slice(1) };
  return { max: Math.max(max.min || 0, Math.floor((score - 10) / 2) + (max.plus || 0)) };
}

const restAt = ({ rest, later = {} }, level) =>
  later[Math.max(...Object.keys(later).map(Number).filter((l) => l <= level))] || rest;

// Uses of one class and its subclass, the counted columns of their tables first.
function classUses(cls, level, ticked) {
  const of = (part, suffix) => {
    const features = (part.features || [])
      .filter((f) => f.level <= level && (!f.extra || !ticked || ticked.has(f.source)))
      .sort((a, b) => a.level - b.level);
    // a later feature of the same name improves the earlier one
    const uses = new Map([...(part.resources || []), ...features.flatMap((f) => f.uses || [])].map((u) => [u.name, u]));
    return [...uses.values()].map((u) => ({ ...u, id: `${cls.name}:${u.name}${suffix}`, from: part.name, level }));
  };
  return [...of(cls, ""), ...(cls.subclass ? of(cls.subclass, ` (${cls.subclass.name})`) : [])];
}

function featUses(feats, index) {
  return feats.flatMap((feat) => {
    const line = feat.source && index?.feats?.find((f) => f.name === feat.name && f.source === feat.source);
    return (line?.uses || []).map((u) => ({ ...u, id: `feat:${feat.id}:${u.name}`, from: feat.name, level: 1 }));
  });
}

// `details`: the picked classes as loaded, in the order of `picks`; `pact` from slotTotals.
export function resourcesOf({ picks, details, feats, index, values, pact }) {
  const total = characterLevel(values) ?? (picks.reduce((sum, p) => sum + p.level, 0) || null);
  const ticked = index && tickedBooks(values, index);
  const uses = [
    ...picks.flatMap((pick, i) => (details[i] && typeof details[i] === "object" ? classUses(details[i], pick.level, ticked) : [])),
    ...(pact ? [{ id: "pact", name: `Pact Magic (Level ${pact.level})`, from: "Warlock", max: { n: pact.count }, rest: "short", level: 1 }] : []),
    ...featUses(feats, index),
  ];
  const counters = readCounters(values._counters);
  const used = readUsed(values._used);
  const usedOf = (id, max) => (max === Infinity ? 0 : Math.min(used[id] || 0, max ?? 0));

  const calculated = uses.flatMap((u) => {
    const { max = null, missing } = amount(u.max, u.level, total, values);
    if (max !== null && max <= 0) return [];
    const rules = { max, rest: restAt(u, u.level) };
    const own = counters.find((c) => c.of === u.id);
    const now = own?.max ?? max;
    return {
      id: u.id,
      name: u.name,
      from: u.from,
      max: now,
      ...(now === null && { missing }),
      rest: own?.rest ?? rules.rest,
      rules,
      text: Boolean(u.text) && !own?.max && !own?.rest, // corrected ones are the player's
      used: usedOf(u.id, now),
      ...(own?.hidden && { hidden: true }),
    };
  });
  const own = counters.filter((c) => !c.of).map((c) => ({ ...c, own: true, used: usedOf(c.id, c.max) }));
  return [...calculated, ...own];
}
