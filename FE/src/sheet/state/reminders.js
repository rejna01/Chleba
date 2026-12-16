// When to remind the player of concentration. Nothing ends by itself, the player answers.

import { ENDS_CONCENTRATION, readConcentration, readConditions } from "./conditions.js";
import { readHp } from "./hp.js";

// what ends concentration now, or null
export function endingReason(values) {
  const { hp, full } = readHp(values);
  if (hp === 0 && !full) return "0 HP";
  return readConditions(values).find((c) => ENDS_CONCENTRATION.includes(c.n))?.n ?? null;
}

// Damage the DM dealt: how much HP and temporary HP went down together.
export function lossBetween(before, after) {
  const a = readHp(before);
  const b = readHp(after);
  if (a.hp === null || b.hp === null) return 0;
  const temp = a.temp === null || b.temp === null ? 0 : a.temp - b.temp;
  return Math.max(0, a.hp - b.hp + temp);
}

// The reminder after a change, or null: { spell, damage } or { spell, ends: the reason }.
export function reminderAfter(before, after, damage) {
  const { on, spell } = readConcentration(after);
  if (!on) return null;
  const ends = endingReason(after);
  if (ends) return ends === endingReason(before) && !damage ? null : { spell, ends };
  return damage > 0 ? { spell, damage } : null;
}

// Without what is over: another spell or none is held, the reason of the end is gone or said again.
export function stillTrue(list, values) {
  const { on, spell } = readConcentration(values);
  const now = on ? list.filter((r) => r.spell === spell) : [];
  const ends = endingReason(values) && now.findLast((r) => r.ends);
  return now.filter((r) => !r.ends || r === ends);
}

// an end makes the rolls pointless
export function shownReminders(list, values) {
  const now = stillTrue(list, values);
  const ends = now.find((r) => r.ends);
  return ends ? [ends] : now;
}
