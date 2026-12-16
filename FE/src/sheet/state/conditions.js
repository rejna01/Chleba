// Conditions, exhaustion and concentration, stored as the DM Screen writes them. The changes are
// functions (values) => { field: new text }, {} when there is nothing to change.

export const CONDITIONS = [
  "Blinded", "Charmed", "Deafened", "Frightened", "Grappled", "Incapacitated", "Invisible",
  "Paralyzed", "Petrified", "Poisoned", "Prone", "Restrained", "Stunned", "Unconscious",
];
export const EXHAUSTION = "Exhaustion"; // the 15th has levels
export const MAX_EXHAUSTION = 6;
export const ENDS_CONCENTRATION = ["Incapacitated", "Paralyzed", "Petrified", "Stunned", "Unconscious"];

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const parsed = (raw) => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};
const isCondition = (c) => Boolean(c && typeof c.n === "string" && c.n.trim());
const isExhaustion = (c) => isCondition(c) && c.n === EXHAUSTION;
const storedList = (values) => {
  const list = parsed(values._conditions);
  return Array.isArray(list) ? list : [];
};
const level = (n) => Math.min(MAX_EXHAUSTION, Math.max(0, parseInt(n, 10) || 0));

export const readConditions = (values) => storedList(values).filter((c) => isCondition(c) && !isExhaustion(c));

export function readExhaustion(values) {
  const entry = storedList(values).find(isExhaustion); // what the DM Screen shows
  return entry ? level(entry.l) || 1 : level(values._exh);
}

export function readConcentration(values) {
  const { on, spell } = parsed(values._conc) || {};
  return { on: Boolean(on), spell: typeof spell === "string" ? spell : "" };
}

export const setExhaustion = (next) => (values) => {
  if (!Number.isInteger(next) || next < 0 || next > MAX_EXHAUSTION) return {};
  const list = storedList(values);
  const there = list.some(isExhaustion);
  if (readExhaustion(values) === next && there === next > 0 && level(values._exh) === next) return {};
  const changed = there
    ? list.flatMap((c) => (!isExhaustion(c) ? [c] : next ? [{ ...c, l: next }] : []))
    : [...list, ...(next ? [{ n: EXHAUSTION, l: next }] : [])];
  return { _conditions: JSON.stringify(changed), _exh: String(next) };
};

export const addCondition = (name) => (values) => {
  const n = [...CONDITIONS, EXHAUSTION].find((c) => same(c, name)) || name.trim();
  if (n === EXHAUSTION) return readExhaustion(values) ? {} : setExhaustion(1)(values);
  if (!n || readConditions(values).some((c) => same(c.n, n))) return {};
  return { _conditions: JSON.stringify([...storedList(values), { n }]) };
};

// one that comes from a weapon (`w`) belongs to the friend's journal and ends there
export const removeCondition = (name) => (values) => {
  const list = storedList(values);
  const kept = list.filter((c) => !isCondition(c) || c.n !== name || c.w);
  return kept.length === list.length ? {} : { _conditions: JSON.stringify(kept) };
};

const withConcentration = (values, next) => {
  const now = readConcentration(values);
  if (now.on === next.on && (!next.on || now.spell === next.spell)) return {};
  return { _conc: JSON.stringify(next) };
};
export const concentrate = (spell) => (values) => withConcentration(values, { on: true, spell: spell.trim() });
export const endConcentration = () => (values) => withConcentration(values, { on: false, spell: readConcentration(values).spell });

const EFFECTS_2014 = [
  "Disadvantage na ability checky",
  "Speed poloviční",
  "Disadvantage na útoky a saving throwy",
  "Max HP poloviční",
  "Speed 0",
];

// The sheet only says what the level does; its numbers don't change by themselves.
export function exhaustionEffects(now, old2014) {
  if (!now) return [];
  if (now >= MAX_EXHAUSTION) return ["Smrt"];
  if (!old2014) return [`−${2 * now} ke všem d20 testům`, `−${5 * now} ft Speed`];
  return EFFECTS_2014.slice(0, now).filter((text) => now < 5 || text !== "Speed poloviční");
}
