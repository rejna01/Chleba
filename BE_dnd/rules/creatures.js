// Creatures as the sheet shows them: short texts and the few values the sheet calculates with.

const { resolveCopies } = require("./creatureCopies");

const ALIGNMENT = { L: "lawful", N: "neutral", C: "chaotic", G: "good", E: "evil", NX: "neutral", NY: "neutral", U: "unaligned", A: "any alignment" };
// "any …" is written as a list of all it can be
const ANY = {
  "C,E,L,NX": "any evil", "C,G,L,NX": "any good", "C,E,G,NY": "any chaotic", "E,G,L,NY": "any lawful",
  "N,NX,NY": "any neutral", "C,E,G,NX,NY": "any non-lawful", "E,G,L,NX,NY": "any non-chaotic", "C,E,L,NX,NY": "any non-good", "C,G,L,NX,NY": "any non-evil",
};
const SIZES = { T: "Tiny", S: "Small", M: "Medium", L: "Large", H: "Huge", G: "Gargantuan" };
const DAMAGE = [
  ["resist", "Damage Resistances"], ["immune", "Damage Immunities"], ["vulnerable", "Damage Vulnerabilities"], ["conditionImmune", "Condition Immunities"],
];
const SECTIONS = [
  ["trait", "Traits"], ["spellcasting", "Spellcasting"], ["action", "Actions"], ["bonus", "Bonus Actions"],
  ["reaction", "Reactions"], ["legendary", "Legendary Actions"], ["mythic", "Mythic Actions"],
];
const SCORES = ["str", "dex", "con", "int", "wis", "cha"];

const firstPart = (ref) => ref.split("|")[0];
const baseType = (type) => {
  const t = type?.type ?? type;
  return t?.choose ? t.choose.join(" or ") : typeof t === "string" ? t : "";
};
const challenge = (cr) => {
  const text = cr?.cr ?? cr;
  return /^\d+(\/\d+)?$/.test(text ?? "") ? text : undefined;
};

function typeText(type) {
  if (type?.typeHidden) return "";
  const base = type?.swarmSize ? `swarm of ${SIZES[type.swarmSize]} ${baseType(type)}s` : baseType(type);
  const tags = (type?.tags || []).map((t) => (typeof t === "string" ? t : `${t.prefix} ${t.tag}`));
  return tags.length ? `${base} (${tags.join(", ")})` : base;
}

function alignmentText({ alignment, alignmentPrefix }) {
  const words = (list) =>
    typeof list[0] === "object"
      ? list.map((a) => a.special ?? words(a.alignment) + (a.note ? ` (${a.note})` : "")).join(" or ")
      : ANY[[...list].sort().join()] || list.map((a) => ALIGNMENT[a] || a).join(" ");
  return alignment?.length ? (alignmentPrefix || "") + words(alignment) : "";
}

function armorClass(list = []) {
  if (list[0]?.special !== undefined) return { special: String(list[0].special) };
  const one = (a) => {
    if (typeof a === "number") return `, ${a}`;
    const from = a.from?.length ? ` (${a.from.join(", ")})` : "";
    const text = a.special ?? `${a.ac}${from}${a.condition ? ` ${a.condition}` : ""}`;
    return a.braces ? ` (${text})` : `, ${text}`;
  };
  return { text: list.map(one).join("").replace(/^, /, "") };
}

function speeds(speed) {
  const numbers = typeof speed === "number" ? { walk: speed } : speed || {};
  const { alternate = {}, choose } = numbers;
  const out = { speed: {}, speedNotes: {}, speedMore: [] };
  for (const [kind, list] of Object.entries(alternate))
    for (const { number, condition } of list) out.speedMore.push(`${kind === "walk" ? "" : `${kind} `}${number} ft. ${condition || ""}`.trim());
  if (choose) out.speedMore.push(`${choose.from.join(" or ")} ${choose.amount} ft. ${choose.note || ""}`.trim());
  for (const [kind, v] of Object.entries(numbers)) {
    const n = v === true && kind !== "canHover" ? numbers.walk : v?.number ?? v; // true: as fast as it walks
    if (typeof n === "number") out.speed[kind] = n;
    if (v?.condition) out.speedNotes[kind] = v.condition;
  }
  return out;
}

function damageLine(list, kind, name) {
  if (list.length === 1 && list[0].special) return { name, special: list[0].special };
  const words = (items) => {
    const plain = items.filter((i) => typeof i === "string").join(", ");
    const others = items.filter((i) => typeof i !== "string").map((i) => i.special ?? [i.preNote, words(i[kind]), i.note].filter(Boolean).join(" "));
    return [plain, ...others].filter(Boolean).join("; ");
  };
  return { name, text: words(list) };
}

const capitals = (s) => s.replace(/(^| )(?!of )\w/g, (c) => c.toUpperCase());

// { skills: { stealth: "+4" }, skillsMore: what isn't one skill with one number }
function skills({ other = [], special, ...all } = {}) {
  const more = other.map(({ oneOf }) => `one of ${Object.entries(oneOf).map(([k, n]) => `${capitals(k)} ${n}`).join(", ")}`);
  if (special) more.push(special);
  return {
    skills: Object.fromEntries(Object.entries(all).map(([k, n]) => [k, /^\d/.test(n) ? `+${n}` : String(n)])),
    ...(more.length && { skillsMore: more }),
  };
}

const PER = { daily: "day", rest: "Short or Long Rest", restLong: "Long Rest" };

function spellEntry(s) {
  const hidden = new Set(s.hidden || []);
  const lines = [];
  const add = (title, list) => {
    const shown = list.filter((x) => !x.hidden).map((x) => x.entry ?? x);
    if (shown.length) lines.push(`${title}: ${shown.join(", ")}`);
  };
  // { "2e": […], "1": […] }, the most uses first
  const byUses = (part, title) =>
    Object.entries((!hidden.has(part) && s[part]) || {})
      .sort(([a], [b]) => parseInt(b, 10) - parseInt(a, 10))
      .forEach(([k, list]) => add(title(parseInt(k, 10)) + (k.endsWith("e") ? " each" : ""), list));
  for (const [part, title] of [["constant", "Constant"], ["will", "At will"], ["ritual", "Rituals"]])
    if (s[part] && !hidden.has(part)) add(title, s[part]);
  for (const [part, per] of Object.entries(PER)) byUses(part, (n) => `${n}/${per}`);
  byUses("recharge", (n) => (n === 6 ? "Recharge 6" : `Recharge ${n}–6`));
  byUses("charges", (n) => `${n} charge${n > 1 ? "s" : ""}`);
  byUses("legendary", (n) => `${n} legendary action${n > 1 ? "s" : ""}`);
  for (const [level, { slots, lower, spells }] of Object.entries((!hidden.has("spells") && s.spells) || {})) {
    const title = level === "0" ? "Cantrips" : `Level ${lower ? `${lower}–` : ""}${level}`;
    add(slots ? `${title} (${slots} slot${slots > 1 ? "s" : ""})` : title, spells);
  }
  return {
    name: s.name,
    entries: [...(s.headerEntries || []), ...(lines.length ? [{ type: "list", items: lines }] : []), ...(s.footerEntries || [])],
  };
}

function sections(c) {
  const cast = (c.spellcasting || []).map((s) => ({ part: s.displayAs || "spellcasting", entry: spellEntry(s) }));
  return SECTIONS.map(([part, title]) => {
    const own = part === "spellcasting" ? [] : (c[part] || []).map((e) => ({ ...(e.name && { name: e.name }), entries: e.entries || [] }));
    const entries = [...own, ...cast.filter((s) => s.part === part).map((s) => s.entry)];
    const before = [c[`${part}Note`] || [], c[`${part}Header`] || [], part === "legendary" ? `{@i ${c.legendaryActions || 3} per round}` : []].flat();
    return entries.length ? { title, entries: [...before, ...entries] } : null;
  }).filter(Boolean);
}

const summoned = (c) => ({
  ...(c.summonedByClass && { by: firstPart(c.summonedByClass) }),
  ...(c.summonedBySpell && { spell: firstPart(c.summonedBySpell) }),
});

function statblock(c) {
  const { speed, speedNotes, speedMore } = speeds(c.speed);
  const cr = challenge(c.cr);
  const list = (name, items) => (items?.length ? [{ name, text: items.join(", ") }] : []);
  return {
    name: c.name,
    source: c.source,
    size: c.size || [],
    type: typeText(c.type),
    alignment: alignmentText(c),
    ...(cr && { cr }),
    ac: armorClass(c.ac),
    hp: c.hp?.special !== undefined ? { special: String(c.hp.special) } : { average: c.hp?.average ?? null, formula: c.hp?.formula ?? "" },
    speed,
    ...(Object.keys(speedNotes).length && { speedNotes }),
    ...(speedMore.length && { speedMore }),
    scores: Object.fromEntries(SCORES.filter((a) => typeof c[a] === "number").map((a) => [a, c[a]])),
    saves: c.save || {},
    ...skills(c.skill || {}),
    ...(c.passive != null && { passive: c.passive }),
    lines: [
      ...list("Senses", c.senses),
      ...list("Languages", c.languages),
      ...DAMAGE.filter(([kind]) => c[kind]?.length).map(([kind, name]) => damageLine(c[kind], kind, name)),
    ],
    sections: sections(c),
    ...summoned(c),
    ...(c.summonedBySpell && { spellLevel: c.summonedBySpellLevel || 1 }),
  };
}

const listLine = (c) => {
  const cr = challenge(c.cr);
  const { speed } = speeds(c.speed);
  return { name: c.name, source: c.source, type: baseType(c.type), ...(cr && { cr }), ...(Object.keys(speed).length && { speeds: speed }), ...(c.type?.swarmSize && { swarm: true }), ...summoned(c), ...(c.familiar && { familiar: true }) };
};

// -> { list: one line each, bySource: Map(book, { name: statblock }), failed }
function prepareCreatures(all, templates) {
  const { creatures: whole, failed } = resolveCopies(all, templates);
  const creatures = whole.filter((c) => c.hp || c.ac); // a few are only a name
  const bySource = new Map();
  for (const c of creatures) {
    if (!bySource.has(c.source)) bySource.set(c.source, {});
    bySource.get(c.source)[c.name] = statblock(c);
  }
  const list = creatures.map(listLine).sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
  return { list, bySource, failed };
}

module.exports = { prepareCreatures };
