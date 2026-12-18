// Ability scores of a new character: { str: "15", ... } as typed, before bonuses.
import { numberIn } from "../../sheet/values.js";

export const SHORTS = ["str", "dex", "con", "int", "wis", "cha"];
export const STANDARD = [15, 14, 13, 12, 10, 8];
export const LOWEST = 8;
export const HIGHEST = 15;
const COSTS = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
const POINTS = 27;
const MOST = 20; // a bonus never raises a score over this

export const scoreOf = (scores, id) => numberIn(scores[id], 30) || null;
const cost = (score) => COSTS[score] ?? 0;
export const pointsLeft = (scores) => POINTS - SHORTS.reduce((sum, id) => sum + cost(scoreOf(scores, id)), 0);

export const startScores = (method, scores) => (method === "points" ? Object.fromEntries(SHORTS.map((id) => [id, String(LOWEST)])) : method === "standard" ? {} : scores);

// The standard array has each number once: one taken from another ability is swapped with it.
export function assign(scores, id, value) {
  const next = { ...scores, [id]: value };
  const other = SHORTS.find((s) => s !== id && value && scores[s] === value);
  if (other) next[other] = scores[id] || "";
  return next;
}

// why the scores can't be used, "" when they can; ones not filled in are fine
export function scoresProblem(method, scores) {
  const written = SHORTS.filter((id) => String(scores[id] ?? "").trim());
  const known = written.map((id) => scoreOf(scores, id));
  if (known.includes(null)) return "Ability je číslo od 1 do 30.";
  if (method === "standard" && (new Set(known).size !== known.length || known.some((n) => !STANDARD.includes(n)))) return "Standard array má každé číslo jen jednou.";
  if (method === "points" && known.some((n) => n < LOWEST || n > HIGHEST)) return `V point buy je ability od ${LOWEST} do ${HIGHEST}.`;
  return method === "points" && pointsLeft(scores) < 0 ? "Na tohle nemáš dost bodů." : "";
}

export function withBonus(score, bonus) {
  if (score === null) return null;
  return bonus > 0 ? Math.max(score, Math.min(MOST, score + bonus)) : Math.max(1, score + bonus);
}
