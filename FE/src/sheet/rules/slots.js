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
    .filter(({ from }) => from?.slots);
  const warlock = known.find(({ cls }) => cls.pact);
  const [count, level] = warlock ? warlock.cls.pact[warlock.level - 1] : [];
  if (!casters.length) return { slots: warlock ? { [level]: count } : {}, pact: null };
  const combined = casters.reduce((sum, c) => sum + (SHARE[c.from.caster]?.(c.level) ?? 0), 0);
  const row = casters.length === 1 ? casters[0].from.slots[casters[0].level - 1] : COMBINED[Math.min(combined, 20) - 1];
  return { slots: byLevel(row), pact: warlock ? { count, level } : null };
}

// The calculated number to offer beside what the player wrote; null when there is nothing to offer.
export function offer(stored, calculated) {
  const text = String(stored ?? "").trim();
  if (!text || !calculated) return null;
  const written = (text.match(/\d+/g) || []).map(Number); // "3/4" is 3 left of 4
  return written.length && Math.max(...written) === calculated ? null : calculated;
}
