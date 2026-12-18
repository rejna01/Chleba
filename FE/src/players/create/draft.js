// What the player has chosen for a new character. Nothing here is stored before "Vytvořit".
// `data`: { detail, species, background }, what was picked as the rules data has it; null when
// nothing is, { name, own: true } for the player's own.
import { SHORTS, startScores } from "./scores.js";
import { SKILL_LABELS } from "../../sheet/abilities.js";

const VERSION = 1;
export const EMPTY = {
  v: VERSION,
  edition: "2024",
  name: "",
  id: null, // the address, when the player wrote their own
  cls: null,
  species: null,
  background: null,
  method: "standard",
  scores: {},
  bonus: { at: 0, picks: {} }, // which alternative, and { "group:place": ability }
  skills: {}, // { group: [skills] }
  feats: {}, // { group: { name, source } }
  profText: null, // null follows the rules
  books: null,
  tried: null, // the address of an attempt whose answer never came
};

const without = (choices, part) => Object.fromEntries(Object.entries(choices).filter(([id]) => !id.startsWith(`${part}:`)));
const bonusGiver = (draft) => (draft.edition === "2024" ? "background" : "species");

// One change. Choices that belonged to what is replaced go away, the others stay.
export function change(draft, part, value) {
  const next = { ...draft, [part]: value };
  if (part === "edition") next.bonus = EMPTY.bonus;
  if (part === "method") next.scores = startScores(value, draft.scores);
  if (part === "cls") next.skills = without(draft.skills, "cls");
  if (part === "species" || part === "background") {
    next.skills = without(without(draft.skills, part), "extra");
    next.feats = without(draft.feats, part);
    if (part === bonusGiver(draft)) next.bonus = EMPTY.bonus;
  }
  return next;
}

// ---- ability bonuses

const FREE = [[2, 1], [1, 1, 1]].map((amounts) => ({ fixed: {}, choose: [{ from: SHORTS, amounts }] }));

// Who gives them and how. Without any in the data, or with the player's own, the choice is free.
export function bonusSource(draft, data) {
  const part = bonusGiver(draft);
  const giver = data[part];
  if (!giver) return { part, alternatives: [] };
  return giver.bonus?.length ? { part, alternatives: giver.bonus } : { part, alternatives: FREE, free: true };
}

// The places to fill of the chosen alternative: [{ key, amount, from, picked }]. One ability fills
// only one place of a group.
export function bonusPlaces(draft, data) {
  const { alternatives } = bonusSource(draft, data);
  const chosen = alternatives[draft.bonus.at] || alternatives[0];
  return (chosen?.choose || []).flatMap(({ from, amounts }, g) => {
    const used = new Set();
    return amounts.map((amount, i) => {
      const key = `${g}:${i}`;
      const wanted = draft.bonus.picks[key];
      const picked = from.includes(wanted) && !used.has(wanted) ? wanted : "";
      used.add(picked);
      return { key, group: g, amount, from, picked };
    });
  });
}

export function bonuses(draft, data) {
  const { alternatives } = bonusSource(draft, data);
  const out = { ...(alternatives[draft.bonus.at] || alternatives[0])?.fixed };
  for (const { picked, amount } of bonusPlaces(draft, data)) if (picked) out[picked] = (out[picked] || 0) + amount;
  return out;
}

// ---- skills

// { fixed: [skills], groups: [{ id, part, from, count, picked }] }. Nobody is proficient twice: a skill
// given twice leaves a free choice, and what one group has the next ones don't offer.
export function skillChoices(draft, data) {
  const given = { species: data.species?.skills, background: data.background?.skills, cls: data.detail?.start?.skills };
  const all = ["species", "background", "cls"].flatMap((part) => given[part]?.fixed || []);
  const fixed = [...new Set(all)];
  const wanted = ["species", "background", "cls"].flatMap((part) => (given[part]?.choose || []).map((c, i) => ({ id: `${part}:${i}`, part, ...c })));
  if (all.length > fixed.length) wanted.push({ id: "extra:0", part: "extra", from: Object.keys(SKILL_LABELS), count: all.length - fixed.length });
  const taken = new Set(fixed);
  const groups = wanted.map((group) => {
    const picked = (draft.skills[group.id] || []).filter((s) => group.from.includes(s) && !taken.has(s)).slice(0, group.count);
    picked.forEach((s) => taken.add(s));
    return { ...group, picked };
  });
  // what can still be picked in each: not what is taken elsewhere
  return {
    fixed,
    groups: groups.map((g) => {
      const from = g.from.filter((s) => g.picked.includes(s) || !taken.has(s));
      return { ...g, from, count: Math.min(g.count, from.length) };
    }),
  };
}

export function toggleSkill(draft, group, skill) {
  const picked = group.picked.includes(skill) ? group.picked.filter((s) => s !== skill) : [...group.picked, skill];
  return picked.length > group.count ? draft : { ...draft, skills: { ...draft.skills, [group.id]: picked } };
}

// ---- feats: { fixed: [{ name, source, note }], groups: [{ id, part, category, picked }] }

// Only a feat the index says can be taken again is there twice.
export function featChoices(draft, data, index) {
  const parts = ["species", "background"];
  const fixed = parts.flatMap((part) => data[part]?.feats?.fixed || []);
  const taken = new Set(fixed.map((f) => f.name));
  const again = (f) => index?.feats.some((x) => x.name === f.name && x.source === f.source && x.repeatable);
  const groups = parts.flatMap((part) =>
    (data[part]?.feats?.choose || [])
      .flatMap(({ category, count }) => Array(count).fill(category))
      .map((category, i) => {
        const id = `${part}:${i}`;
        const wanted = draft.feats[id];
        const picked = wanted && (!taken.has(wanted.name) || again(wanted)) ? wanted : null;
        if (picked) taken.add(picked.name);
        return { id, part, category, picked };
      }),
  );
  return { fixed, groups };
}

// ---- the draft kept in the browser

const isText = (v) => typeof v === "string";
const isObject = (v) => Boolean(v && typeof v === "object" && !Array.isArray(v));
const isPick = (v) => v === null || (isObject(v) && isText(v.name) && (v.own === true || isText(v.source)));
const allAre = (v, check) => isObject(v) && Object.values(v).every(check);
const CHECKS = {
  v: (v) => v === VERSION,
  edition: (v) => v === "2024" || v === "2014",
  name: isText,
  id: (v) => v === null || isText(v),
  cls: (v) => isPick(v) && !v?.own,
  species: isPick,
  background: isPick,
  method: (v) => ["standard", "points", "own"].includes(v),
  scores: (v) => allAre(v, isText),
  bonus: (v) => isObject(v) && Number.isInteger(v.at) && allAre(v.picks, isText),
  skills: (v) => allAre(v, (s) => Array.isArray(s) && s.every(isText)),
  feats: (v) => allAre(v, (f) => isObject(f) && isPick(f) && !f.own),
  profText: (v) => v === null || isText(v),
  books: (v) => v === null || isText(v),
  tried: (v) => v === null || isText(v),
};

// null when it isn't whole: a new one starts instead
export function readDraft(text) {
  try {
    const draft = JSON.parse(text);
    const whole = isObject(draft) && Object.keys(CHECKS).every((part) => Object.hasOwn(draft, part) && CHECKS[part](draft[part]));
    return whole ? Object.fromEntries(Object.keys(CHECKS).map((part) => [part, draft[part]])) : null;
  } catch {
    return null;
  }
}

// nothing chosen yet; which rules and method are switched on doesn't count
export function isEmpty(draft) {
  const { edition, method } = draft;
  return JSON.stringify(draft) === JSON.stringify({ ...EMPTY, edition, method, scores: startScores(method, {}) });
}
