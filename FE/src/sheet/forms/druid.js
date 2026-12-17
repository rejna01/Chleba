// What a druid may turn into, by the Druid class they picked (its edition, not the other classes').

const CLASS = "Druid";
const FEATURE = "Wild Shape";
export const ELEMENTALS = ["Air Elemental", "Earth Elemental", "Fire Elemental", "Water Elemental"];

const at = (level, steps) => steps.findLast(([from]) => level >= from)[1];
const challengeOf = (cr) => {
  const [a, b] = String(cr).split("/").map(Number);
  return b ? a / b : a;
};
const FRACTIONS = { 0.125: "1/8", 0.25: "1/4", 0.5: "1/2" };
const crText = (n) => FRACTIONS[n] || String(n);

// null for who can't use Wild Shape (or when the class isn't loaded)
export function druidOf(picks, details) {
  const i = details.findIndex((d) => d && typeof d === "object" && d.name === CLASS && d.features?.some((f) => f.name === FEATURE));
  const pick = picks[i];
  const detail = details[i];
  const shape = detail?.features.find((f) => f.name === FEATURE);
  if (!pick || pick.level < shape.level) return null;
  const { level } = pick;
  const old2014 = detail.edition === "2014";
  const gained = [...detail.features, ...(detail.subclass?.features || [])].filter((f) => f.level <= level);
  const has = (name) => gained.some((f) => f.name === name);
  const starry = gained.find((f) => f.name === "Starry Form");
  const circle = gained.find((f) => f.name === "Circle Forms"); // of the Moon
  const newMoon = Boolean(circle) && (circle.source || detail.subclass.source) === "XPHB"; // also reprinted elsewhere
  return {
    level,
    old2014,
    known: old2014 ? null : at(level, [[0, 4], [4, 6], [8, 8]]),
    cr: circle ? Math.max(1, Math.floor(level / 3)) : at(level, [[0, 0.25], [4, 0.5], [8, 1]]),
    fly: level >= 8,
    swim: !old2014 || level >= 4,
    temp: old2014 ? 0 : level * (newMoon ? 3 : 1),
    circleAc: newMoon,
    circleSave: newMoon && has("Improved Circle Forms"),
    circleSpells: newMoon,
    elementals: has("Elemental Wild Shape"),
    casts: has("Beast Spells"),
    stars: (starry?.entries || []).filter((e) => e?.name && Array.isArray(e.entries)).map(({ name, entries }) => ({ name, entries })),
    switching: has("Twinkling Constellations"),
    recommended: [...JSON.stringify(shape.entries).matchAll(/\{@creature ([^|{}]+)\|([^|{}]+)/g)].map(([, name, source]) => ({ name, source })),
    resource: `${CLASS}:${FEATURE}`,
  };
}

// a known form has no type until the list of creatures is there
const isElemental = (line, druid) => druid.elementals && ELEMENTALS.includes(line.name) && (line.type ?? "elemental") === "elemental";
export const usesOf = (line, druid) => (isElemental(line, druid) ? 2 : 1);

// why the druid can't take it yet, null when they can; `line` as in the list of creatures
export function unfit(line, druid) {
  if (isElemental(line, druid)) return null;
  if (line.swarm) return "swarm";
  if (line.type !== "beast") return "není beast";
  if (line.spell || line.by) return "jen pro společníky";
  if (!line.cr) return "neznámé CR";
  if (challengeOf(line.cr) > druid.cr) return `CR ${line.cr}, smíš do ${crText(druid.cr)}`;
  if (line.speeds?.fly && !druid.fly) return "létá";
  if (line.speeds?.swim && !druid.swim) return "plave";
  return null;
}

// "CR do 1/2, bez létání"
export function limitText(druid) {
  const without = [...(druid.fly ? [] : ["létání"]), ...(druid.swim ? [] : ["plavání"])];
  return `CR do ${crText(druid.cr)}${without.length ? `, bez ${without.join(" a ")}` : ""}${druid.elementals ? ", nebo elementál za 2 použití" : ""}`;
}

const MOST = 50; // lines drawn at once

// Forms to add: the highest challenge first. `all`: also what doesn't fit, with `why`. `hidden` are
// in other books.
export function formOptions({ list, druid, ticked, known = [], search = "", all = false }) {
  const wanted = search.trim().toLowerCase();
  const isKnown = (c) => known.some((k) => k.name === c.name && k.source === c.source);
  const found = list
    .filter((c) => (wanted ? c.name.toLowerCase().includes(wanted) : c.type === "beast" || isElemental(c, druid)))
    .map((line) => ({ ...line, why: unfit(line, druid) }))
    .filter((c) => (all || !c.why) && !isKnown(c));
  const shown = found.filter((c) => ticked.has(c.source));
  const starts = (c) => (wanted && c.name.toLowerCase().startsWith(wanted) ? 0 : 1);
  const order = (a, b) =>
    starts(a) - starts(b) || challengeOf(b.cr ?? 0) - challengeOf(a.cr ?? 0) || a.name.localeCompare(b.name) || a.source.localeCompare(b.source);
  return { lines: shown.sort(order).slice(0, MOST), more: Math.max(0, shown.length - MOST), hidden: found.length - shown.length };
}

// the line under a form's name
const speedsText = (speeds = {}) =>
  Object.entries(speeds)
    .map(([kind, feet]) => `${kind === "walk" ? "" : `${kind} `}${feet} ft.`)
    .join(", ");
export const formInfo = (line, bookName) => [line.cr && `CR ${line.cr}`, speedsText(line.speeds), bookName(line.source)].filter(Boolean).join(" · ");
