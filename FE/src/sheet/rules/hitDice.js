// Hit Dice as the players write them: "5/7" and "3" can mean what is left or what is used
// (`meaning`: "left", "used", null when not known), "9d10" always means what is left.

const PAIR = /^(\d{1,2})\s*\/\s*(\d{1,2})$/;
const NUMBER = /^\d{1,2}$/;
const DICE = /^(\d{1,2})\s*[dk]\s*(\d{1,2})$/i;

const str = (v) => String(v ?? "").trim();

// `total`: the character's level or null. null = empty; `unclear` = it can't be counted with;
// `left: null` = the player has to say what it means.
export function readDice(text, total, meaning) {
  const t = str(text);
  if (!t) return null;
  const pair = PAIR.exec(t);
  const dice = DICE.exec(t);
  const all = pair ? Number(pair[2]) : total;
  const unclear = { total: all, unclear: true };
  if (!all || (!pair && !dice && !NUMBER.test(t))) return unclear;
  const n = Number((pair || dice)?.[1] ?? t);
  // "1d8" is mostly only the kind of the die, unless a rest wrote it (see diceMeaning)
  if (n > all || (dice && n === 1 && all > 1 && meaning !== "left")) return unclear;
  if (dice) return { total: all, left: n, form: "dice" };
  return { total: all, left: meaning === "left" ? n : meaning === "used" ? all - n : null, form: pair ? "pair" : "number" };
}

// `left` in the form the player used; a pair into an empty field
export function writeDice(text, total, meaning, left) {
  const t = str(text);
  if (DICE.test(t)) return t.replace(/^\d+/, String(left));
  const n = String(meaning === "used" ? total - left : left);
  return NUMBER.test(t) ? n : `${n}/${total}`;
}

// What the text means after the sheet stored it: a count of dice is always what is left, and so is
// the first text in an empty field.
export const diceMeaning = (before, after, meaning) => (DICE.test(str(after)) ? "left" : meaning ?? (str(before) ? null : "left"));

// HP from dice of one kind. `roll`: the sum of the player's, null = the average; `least` per die.
export function diceHp({ count, die, roll, con, least }) {
  if (!count) return 0;
  return Math.max(least * count, (roll ?? count * (die / 2 + 1)) + con * count);
}

// [{ die, count }] the character has in total, [] when not known
export function diceOf(picks, details, total, values) {
  if (picks.length && picks.every((_, i) => details[i]?.hd)) {
    const counts = new Map();
    picks.forEach(({ level }, i) => counts.set(details[i].hd, (counts.get(details[i].hd) || 0) + level));
    return [...counts].map(([die, count]) => ({ die, count }));
  }
  const kinds = [values.totalHitDice, values.hitDice].flatMap((text) => [...str(text).matchAll(/[dk]\s*(\d{1,2})/gi)].map((m) => Number(m[1])));
  const dice = [...new Set(kinds)].filter((die) => [4, 6, 8, 10, 12].includes(die));
  return dice.length === 1 && total ? [{ die: dice[0], count: total }] : [];
}
