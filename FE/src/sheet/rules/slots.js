// Spell slots by the rules, from the picked classes' tables.

// the combined table for several casting classes: every full caster's table
const COMBINED = [
  [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

// levels a class adds to the combined one; the data marks the 2024 half casters "artificer" too
const SHARE = {
  full: (level) => level,
  "1/2": (level) => Math.floor(level / 2),
  artificer: (level) => Math.ceil(level / 2),
  "1/3": (level) => Math.floor(level / 3),
};

const byLevel = (row = []) => Object.fromEntries(row.map((n, i) => [i + 1, n]).filter(([, n]) => n > 0));

// `details` are in the order of `picks`; ones that aren't loaded are skipped.
export function slotTotals(picks, details) {
  const known = picks.map((pick, i) => ({ level: pick.level, cls: details[i] })).filter(({ cls }) => cls && typeof cls === "object");
  const casters = known
    .map(({ level, cls }) => ({ level, from: cls.slots ? cls : cls.subclass }))
    // a class without slots at its level yet doesn't cast
    .filter(({ level, from }) => from?.slots?.[level - 1].some((n) => n > 0));
  const warlock = known.find(({ cls }) => cls.pact);
  const [count, level] = warlock ? warlock.cls.pact[warlock.level - 1] : [];
  // levels the pact slots used to have: 0, so that numbers stored back then can be cleared
  const old = warlock ? Object.fromEntries(warlock.cls.pact.slice(0, warlock.level).map(([, l]) => [l, 0])) : {};
  if (!casters.length) return { slots: warlock ? { ...old, [level]: count } : {}, pact: null };
  const combined = casters.reduce((sum, c) => sum + (SHARE[c.from.caster]?.(c.level) ?? 0), 0);
  const row = casters.length === 1 ? casters[0].from.slots[casters[0].level - 1] : COMBINED[Math.min(combined, 20) - 1];
  return { slots: { ...old, ...byLevel(row) }, pact: warlock ? { count, level } : null };
}

// The spell level whose slot fields hold the pact slots, so a short rest gives them back; null when
// they are a resource, or when a class that may cast as well isn't known.
export function pactFieldLevel(picks, details) {
  const at = details.findIndex((d) => d?.pact);
  const known = picks.every((_, i) => details[i] && typeof details[i] === "object");
  return at < 0 || !known || slotTotals(picks, details).pact ? null : details[at].pact[picks[at].level - 1][1];
}

// The calculated number to offer beside what the player wrote; null when there is nothing to offer.
export function offer(stored, calculated) {
  const text = String(stored ?? "").trim();
  if (!text || calculated === undefined) return null;
  if (calculated === 0) return /^\d+$/.test(text) && Number(text) > 0 ? 0 : null;
  const written = (text.match(/\d+/g) || []).map(Number); // "3/4" is 3 left of 4
  return written.length && Math.max(...written) === calculated ? null : calculated;
}
