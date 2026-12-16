// A companion's statblock with the character's numbers in it, ready to draw.

import { parseText } from "./text.js";
import { characterNumbers, fillText, formula, signed } from "./formulas.js";

const SIZES = { T: "Tiny", S: "Small", M: "Medium", L: "Large", H: "Huge", G: "Gargantuan" };
const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
const plain = (text) => (typeof text === "string" ? parseText(text).map((p) => p.text).join("") : text);
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const title = (s) => s.split(" ").map((w) => (w === "of" ? w : capital(w))).join(" ");

const filled = (x, change) => {
  if (typeof x === "string") return change(x);
  if (Array.isArray(x)) return x.map((e) => filled(e, change));
  if (!x || typeof x !== "object") return x;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === "type" ? v : filled(v, change)]));
};

// What a companion gains with the class level (see BE_dnd/rules/growth.json).
function grown(growth, numbers) {
  const level = growth ? numbers.classLevel(growth.class) : null;
  const out = { features: [] };
  for (const [from, { feature, ...gains }] of Object.entries(growth?.levels || {})) {
    if (!level || Number(from) > level) continue;
    Object.assign(out, gains);
    if (feature) out.features.push(feature);
  }
  return out;
}

const withDamage = (entries, extra) =>
  entries.map((e, i) => (i === entries.length - 1 && typeof e === "string" ? e.replace(/ damage(\.?)$/, ` damage plus ${extra}$1`) : e));

function speedText(speed, notes = {}, more = []) {
  const kinds = Object.entries(speed).map(([kind, feet]) => `${kind === "walk" ? "" : `${kind} `}${feet} ft.${notes[kind] ? ` ${notes[kind]}` : ""}`);
  return [...kinds, ...more].join(", ");
}

const scoresOf = (scores) =>
  ABILITIES.filter((a) => scores[a] !== undefined).map((a) => ({
    name: a.toUpperCase(),
    score: scores[a],
    bonus: Number.isFinite(Number(scores[a])) && scores[a] !== "" ? signed(Math.floor((scores[a] - 10) / 2)) : "",
  }));

const whole = (text) => (/^\s*\d{1,4}\s*$/.test(text ?? "") ? Number(text) : null);

// A statblock the player typed.
function ownStatblock({ own, typed }) {
  const hp = whole(typed?.hp ?? own.hp);
  return {
    subtitle: "Vlastní",
    ac: { text: String(typed?.ac ?? own.ac ?? "") },
    hp: { max: hp, text: hp === null ? own.hp || "" : "" },
    speed: own.speed || "",
    scores: scoresOf(Object.fromEntries(Object.entries(own.scores || {}).filter(([, s]) => s !== ""))),
    details: [],
    sections: own.text ? [{ title: "Text", entries: own.text.split(/\n+/) }] : [],
    choice: null,
    spellLevel: null,
  };
}

// `ac` is { text } and `hp` { max, text }. `unknown`: `text` is a wording the player has to read and
// type the number for; `byRules`: the calculated number under the player's own one.
export function statblockFor(creature, { values, companion = {}, details = [] }) {
  if (companion.own) return ownStatblock(companion);
  const spellLevel = creature.spell ? Math.max(companion.spellLevel || 0, creature.spellLevel) : null;
  const numbers = characterNumbers(values, spellLevel);
  const { growth } = creature;
  const now = grown(growth, numbers);
  const typed = companion.typed || {};
  const number = (text) => {
    const n = formula(text, numbers);
    return n === null ? text : signed(n);
  };

  const acByRules = creature.ac.special === undefined ? null : formula(creature.ac.special, numbers);
  const ac = { text: plain(acByRules === null ? creature.ac.special ?? creature.ac.text : String(acByRules)) };
  if (creature.ac.special !== undefined && acByRules === null) ac.unknown = true;
  const max = creature.hp.special === undefined ? creature.hp.average : formula(creature.hp.special, numbers);
  const hp = { max, text: plain(max === null ? creature.hp.special || "" : creature.hp.formula || "") };
  if (max === null) hp.unknown = true;

  const picked = growth?.choice?.options.includes(companion.choice) ? companion.choice : null;
  const extra = (name) => {
    const roll = now.extraDamage?.[name];
    return roll && `{@damage ${roll}} ${picked ? `${picked.toLowerCase()} damage` : `damage (${growth.choice.label})`}`;
  };
  const sections = creature.sections.map((s) => ({
    title: s.title,
    entries: filled(s.entries, (t) => fillText(t, numbers)).map((e) => (extra(e.name) ? { ...e, entries: withDamage(e.entries, extra(e.name)) } : e)),
  }));
  const owner = growth && details.find((d) => d?.name === growth.class);
  const gained = now.features.map((name) => owner?.subclass?.features.find((f) => f.name === name)).filter(Boolean);
  if (gained.length) sections.push({ title: "From your class", entries: gained.map(({ name, entries }) => ({ name, entries })) });

  const size = (now.size || creature.size).map((s) => SIZES[s] || s).join(" or ");
  const speed = now.fly === "walk" ? { ...creature.speed, fly: creature.speed.walk } : creature.speed;
  const lines = creature.lines.map((l) => ({ name: l.name, text: l.text ?? (picked && growth.choice.for === l.name ? picked : l.special) }));
  const passive = creature.passive === undefined ? null : typeof creature.passive === "number" ? creature.passive : formula(creature.passive, numbers) ?? creature.passive;
  const listed = (all, name) => Object.entries(all).map(([k, text]) => `${name(k)} ${number(text)}`).join(", ");
  return {
    subtitle: [[size, creature.type].filter(Boolean).join(" "), creature.alignment].filter(Boolean).join(", "),
    cr: creature.cr || null,
    ...(creature.by || creature.spell ? { pb: numbers.pb && signed(numbers.pb) } : {}),
    ac: typed.ac ? { text: String(typed.ac), byRules: ac.text } : ac,
    hp: typed.hp ? { max: typed.hp, text: "", byRules: hp.max ?? hp.text } : hp,
    speed: plain(speedText(speed, creature.speedNotes, creature.speedMore)),
    scores: scoresOf(creature.scores),
    details: [
      { name: "Saves", text: listed(creature.saves, (k) => k.toUpperCase()) },
      { name: "Skills", text: [listed(creature.skills, title), ...(creature.skillsMore || [])].filter(Boolean).join(", ") },
      ...lines,
      { name: "Passive Perception", text: passive === null ? "" : String(passive) },
    ].filter((l) => l.text),
    sections,
    choice: growth?.choice ? { label: growth.choice.label, options: growth.choice.options, picked } : null,
    spellLevel: creature.spell ? { from: creature.spellLevel, picked: spellLevel } : null,
  };
}
