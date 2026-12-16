// Wordings in statblocks that depend on the character ("14 + PB", "five times your ranger level").
// Only a wording understood as a whole becomes a number; everything else stays as written.

import { ABILITIES } from "../abilities.js";
import { numberIn } from "../values.js";
import { characterLevel } from "./classes.js";

// "+4" or "14 (8 + prof + wis)"
const written = (text) => {
  const found = /^\s*\+?\s*(\d{1,2})\s*(?:\(.*)?$/.exec(text ?? "");
  return found ? Number(found[1]) : null;
};

// The character's numbers; each is null when the sheet doesn't clearly say it.
export function characterNumbers(values, spellLevel = null) {
  const level = characterLevel(values) || null;
  const pb = written(values.proeficiencyBonus) || (level && 2 + Math.floor((level - 1) / 4));
  return {
    level,
    pb,
    spellLevel,
    spellAttack: written(values.spellAttackBonus),
    spellDc: written(values.spellSaveDC),
    classLevel: (name) => characterLevel(values, name) || null,
    modifier: (ability) => {
      const score = ABILITIES.some((a) => a.id === ability) ? numberIn(values[ability], 30) : null;
      return score === null ? null : Math.floor((score - 10) / 2);
    },
  };
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const count = (word) => (/^\d+$/.test(word) ? Number(word) : WORDS.indexOf(word));
const times = (a, b) => (a === null || b === null || a < 0 ? null : a * b);

const TERMS = [
  [/^[-−]?\d+$/, (n, [all]) => Number(all.replace("−", "-"))],
  [/^pb(?: × (\d))?$/, (n, [, k]) => times(Number(k || 1), n.pb)],
  [/^(?:(\w+) times )?your level$/, (n, [, k]) => times(k ? count(k) : 1, n.level)],
  [/^(?:(\w+) times )?your ([a-z ]+) level$/, (n, [, k, cls]) => times(k ? count(k) : 1, n.classLevel(cls))],
  [/^your (\w+) modifier$/, (n, [, ability]) => n.modifier(ability)],
  [/^(?:the level of the spell|the spell's level|this spell's level)$/, (n) => n.spellLevel],
  [/^(\d+) per spell level$/, (n, [, k]) => times(Number(k), n.spellLevel)],
  [/^(\d+) for each spell level above (\d)(?:st|nd|rd|th)?$/, (n, [, k, from]) => times(Number(k), n.spellLevel && Math.max(0, n.spellLevel - from))],
];

// notes that change nothing; "(Defender only)" is not one of them
const NOTES = /\s*\((?:natural armor|the [^()]* has a number of hit dice [^()]*)\)/g;

export function formula(text, numbers) {
  const terms = String(text).toLowerCase().replace(NOTES, "").replace(/\((pb × \d)\)/g, "$1").trim().split(/\s*\+\s*|\s+plus\s+/);
  if (terms.length > 1 && !terms[0]) terms.shift(); // "+1 + PB"
  let sum = 0;
  for (const term of terms) {
    const [re, value] = TERMS.find(([r]) => r.test(term)) || [];
    const n = re ? value(numbers, re.exec(term)) : null;
    if (n === null || !Number.isFinite(n)) return null;
    sum += n;
  }
  return sum;
}

export const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);

// "1d8 + 3 + summonSpellLevel" and more to add -> "1d8 + 6"; null when it isn't all known
function dice(body, more, n) {
  const own = body.includes("summonSpellLevel") ? body.split("|")[0] : body;
  const counted = own.replace(/\(summonSpellLevel - (\d)\)/g, (_, less) => (n.spellLevel ? n.spellLevel - less : "?"));
  const rolls = [];
  let sum = more;
  for (const part of counted.split(" + ")) {
    if (/^[1-9]\d*d\d+$/.test(part)) rolls.push(part);
    else if (/^\d+$/.test(part)) sum += Number(part);
    else if (part === "PB" && n.pb) sum += n.pb;
    else if (part === "summonSpellLevel" && n.spellLevel) sum += n.spellLevel;
    else return null;
  }
  return rolls.join(" + ") + (sum ? ` ${sum < 0 ? "−" : "+"} ${Math.abs(sum)}` : "");
}

const DICE = /\{@(damage|dice) ([^{}]*)\}(?: (?:plus|\+) (PB\b|your \w+ modifier|this spell's level))?/g;
const SAVE_DC = /(?:\bDC equals? (?:to )?)?(?:\byour spell(?:casting)? save DC\b|\{@dcYourSpellSave[^{}]*\})/gi;
const HALF = /half (?:the|this) (?:spell's level|level of the spell) \(round(?:ed)? down\)/g;

// A text with the parts it understands replaced by the character's numbers.
export function fillText(text, n) {
  const keep = (value, make) => (whole, ...parts) => (value ? make(...parts) : whole);
  return text
    .replace(/\{@hitYourSpellAttack[^{}]*\}/g, keep(n.spellAttack, () => `{@hit ${n.spellAttack}}`))
    .replace(/\byour spell attack modifier to hit\b/g, keep(n.spellAttack, () => `{@hit ${n.spellAttack}} to hit`))
    .replace(/\{@hit (\d+)\} plus PB\b/g, keep(n.pb, (hit) => `{@hit ${Number(hit) + n.pb}}`))
    .replace(/\bPB \+ \{@hit (\d+)\}/g, keep(n.pb, (hit) => `{@hit ${Number(hit) + n.pb}}`))
    .replace(SAVE_DC, keep(n.spellDc, () => `{@dc ${n.spellDc}}`))
    .replace(HALF, keep(n.spellLevel, () => `${Math.floor(n.spellLevel / 2)} (half the spell's level)`))
    .replace(DICE, (whole, tag, body, more) => {
      const added = more ? formula(more, n) : 0;
      const filled = more || /PB|summonSpellLevel/.test(body) ? dice(body, added ?? 0, n) : null;
      if (filled === null) return whole;
      return `{@${tag} ${filled}}${added === null ? whole.slice(whole.indexOf("}") + 1) : ""}`;
    });
}
