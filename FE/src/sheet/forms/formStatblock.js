// A beast's statblock with what the druid keeps: mental scores, proficiencies, their bonus and, for
// the Circle of the Moon, its AC and saves. Where both have a number, the higher one counts.

import { ABILITIES, profId, saveId } from "../abilities.js";
import { characterNumbers, signed } from "../rules/formulas.js";
import { statblockFor } from "../rules/statblock.js";
import { isChecked, numberIn } from "../values.js";

const MENTAL = new Set(["intelligence", "wisdom", "charisma"]);
const spaced = (id) => id.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`); // as the rules data writes skills
const modifier = (score) => Math.floor((score - 10) / 2);
const written = (text) => (/^\s*[+-]?\d{1,2}\s*$/.test(text ?? "") ? Number(text) : null);
const highest = (...numbers) => Math.max(...numbers.filter((n) => n !== null && Number.isFinite(n)));

// `druid` from druidOf, or null when the class isn't known
export function formStatblock(creature, { values, druid }) {
  const { pb } = characterNumbers(values);
  const scores = { ...creature.scores };
  for (const { id, short } of ABILITIES) {
    const own = MENTAL.has(id) ? numberIn(values[id], 30) : null;
    if (own !== null) scores[short.toLowerCase()] = own;
  }
  const mod = (short) => modifier(scores[short] ?? 10);

  // One save or skill, null when neither of them is proficient in it. `times`: 1, or 2 with
  // expertise, 0 without the druid's proficiency; `typed`: the druid's number on the sheet.
  const bonus = (ability, times, typed, beast) => {
    if (!times && beast === undefined) return null;
    const base = mod(ability.short.toLowerCase());
    return highest(written(beast), pb ? base + pb * (times || 1) : base, MENTAL.has(ability.id) ? written(typed) : null);
  };
  const timesOf = (id) => (isChecked(values[profId(id)]) ? Math.max(1, Math.round(parseFloat(values[profId(id)])) || 1) : 0);

  const saves = {};
  const skills = {};
  for (const ability of ABILITIES) {
    const short = ability.short.toLowerCase();
    const save = bonus(ability, Math.min(1, timesOf(ability.id)), values[saveId(ability.id)], creature.saves?.[short]);
    const circle = Boolean(druid?.circleSave) && ability.id === "constitution";
    if (save !== null || circle) saves[short] = (save ?? mod(short)) + (circle ? mod("wis") : 0);
    for (const skill of ability.skills) {
      const n = bonus(ability, timesOf(skill), values[skill], creature.skills?.[spaced(skill)]);
      if (n !== null) skills[spaced(skill)] = n;
    }
  }
  const passive = highest(typeof creature.passive === "number" ? creature.passive : null, 10 + (skills.perception ?? mod("wis")));
  const texts = (numbers) => Object.fromEntries(Object.entries(numbers).map(([k, n]) => [k, signed(n)]));

  const s = statblockFor({ ...creature, scores, saves: texts(saves), skills: texts(skills), passive }, { values });
  const circleAc = 13 + mod("wis");
  const beastAc = Number(/^\d+/.exec(s.ac.text)?.[0] ?? 0);
  return {
    ...s,
    ...(pb && { pb: signed(pb) }),
    ac: druid?.circleAc && circleAc > beastAc ? { text: `${circleAc} (Circle Forms)` } : s.ac,
    hp: druid?.old2014 ? s.hp : { max: null, text: "tvoje" },
  };
}

// what is stored with the form, so the DM can see it
export const numbersOf = (s, druid) => ({
  ac: /^\d+/.exec(s.ac.text)?.[0] ?? "",
  speed: s.speed,
  ...(druid?.old2014 && s.hp.max && { max: s.hp.max }),
});
