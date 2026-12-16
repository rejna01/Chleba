// Searching the creatures of the rules data for a companion.

import { matches } from "./classes.js";

const MOST = 50; // lines drawn at once

const challenge = (cr) => {
  const [a, b] = String(cr).split("/").map(Number);
  return b ? a / b : a;
};

// the creatures a feature the character already has talks about: "steel defender|tce"
function mentioned(picks, details) {
  const found = new Map(); // name -> { classes, books }
  picks.forEach((pick, i) => {
    const detail = details[i];
    if (!detail?.features) return;
    const features = [...detail.features, ...(detail.subclass?.features || [])].filter((f) => f.level <= pick.level);
    for (const [, name, source] of JSON.stringify(features).matchAll(/\{@creature ([^|{}]+)(?:\|([^|{}]*))?/g))
      found.set(`${name}|${source || ""}|${detail.name}`.toLowerCase(), true);
  });
  return (c) => Boolean(c.by) && found.has(`${c.name}|${c.source}|${c.by}`.toLowerCase());
}

// the spells that bring it
const spellsOf = (c) => [c.spell, c.familiar && "Find Familiar"].filter(Boolean);

export const creatureTypes = (list) => [...new Set(list.flatMap((c) => c.type.split(" or ")))].filter(Boolean).sort();
export const challenges = (list) => [...new Set(list.map((c) => c.cr).filter(Boolean))].sort((a, b) => challenge(a) - challenge(b));

// `own`: what the class brings, whatever books are ticked; then the familiars and the rest of the
// ticked books. `more` don't fit, `hidden` are in other books.
export function creatureOptions({ list, index, ticked, search = "", type = "", cr = "", picks = [], details = [] }) {
  const year = new Map((index?.books || []).map((b) => [b.code, b.year || 0]));
  const brought = mentioned(picks, details);
  const wanted = search.trim();
  const fits = (c) =>
    (!wanted || matches(c.name, wanted) || spellsOf(c).some((spell) => matches(spell, wanted))) &&
    (!type || c.type.split(" or ").includes(type)) &&
    (!cr || (c.cr !== undefined && challenge(c.cr) <= challenge(cr)));
  const found = list.filter(fits);
  const starts = (c) => (wanted && c.name.toLowerCase().startsWith(wanted.toLowerCase()) ? 0 : 1);
  const order = (a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name) || (year.get(b.source) || 0) - (year.get(a.source) || 0);

  const own = found.filter(brought);
  const rest = found.filter((c) => !brought(c));
  const shown = rest.filter((c) => ticked.has(c.source));
  const others = shown.filter((c) => !c.familiar);
  return {
    own,
    familiars: shown.filter((c) => c.familiar).sort(order),
    others: others.sort(order).slice(0, MOST),
    more: Math.max(0, others.length - MOST),
    hidden: rest.length - shown.length,
  };
}
