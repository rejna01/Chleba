// Attack and damage of a weapon from the character's numbers, with what they are made of.

import { ABILITIES } from "../abilities.js";
import { characterLevel } from "../rules/classes.js";
import { foundFeats } from "../rules/feats.js";
import { characterNumbers } from "../rules/formulas.js";

const ARCHERY = "Archery";
const DUELING = "Dueling";
const THROWN = "Thrown Weapon Fighting";
const TWO_WEAPONS = "Two-Weapon Fighting";
const STYLES = [ARCHERY, DUELING, THROWN, TWO_WEAPONS];
const STYLE_BONUS = 2;

const short = (ability) => ABILITIES.find((a) => a.id === ability)?.short ?? ability;
const has = (base, property) => base.properties.includes(property);

// The Martial Arts die of a character who is a monk of a known level; null for others.
export function monkOf(values, old2014) {
  const level = characterLevel(values, "Monk");
  if (!level) return null;
  const step = [17, 11, 5, 1].findIndex((from) => level >= from);
  return { die: `1d${[12, 10, 8, 6][step] - (old2014 ? 2 : 0)}`, old2014 };
}

function isMonkWeapon(base, monk) {
  if (!monk || base.ranged) return false;
  if (!monk.old2014) return base.simple || has(base, "Light");
  return base.name === "Shortsword" || (base.simple && !has(base, "Two-Handed") && !has(base, "Heavy"));
}

// Fighting styles that change numbers, from the feats list and the player's own texts and notes.
export function stylesOf({ values, feats, index }) {
  const all = [...feats, ...(index ? foundFeats(index, values, feats) : [])].map((f) => f.name.toLowerCase());
  return new Set(STYLES.filter((name) => all.includes(name.toLowerCase())));
}

// Styles that can matter for this weapon. Archery always counts; the others depend on how it's used.
const usable = (base, styles) =>
  [
    [ARCHERY, base.ranged, true],
    [DUELING, !base.ranged && !has(base, "Two-Handed"), false],
    [THROWN, has(base, "Thrown"), false],
  ].filter(([name, fits]) => fits && styles.has(name));

const average = (dice) => {
  const [, count, sides] = /^(\d+)d(\d+)$/.exec(dice) || [];
  return sides ? (Number(count) * (Number(sides) + 1)) / 2 : Number(dice) || 0;
};
const larger = (a, b) => (average(b) > average(a) ? b : a);

const sum = (parts) => (parts.some((p) => p.n === null) ? null : parts.reduce((all, p) => all + p.n, 0));
const some = (name, n) => (n ? [{ name, n }] : []);

function abilityOf(base, monk, modifier) {
  if (isMonkWeapon(base, monk) || has(base, "Finesse")) {
    const [str, dex] = [modifier("strength"), modifier("dexterity")];
    if (str === null || dex === null) return null;
    return dex > str ? "dexterity" : "strength";
  }
  return base.ranged ? "dexterity" : "strength";
}

// `settings`: what the player changed for the row. A total is null when a number it needs can't be read.
export function attack({ base, magic, settings, values, monk, styles }) {
  const { pb, modifier } = characterNumbers(values);
  const ability = settings.ability ?? abilityOf(base, monk, modifier);
  const mod = { name: ability ? short(ability) : "STR/DEX", n: ability ? modifier(ability) : null };
  const plus = some("magic", settings.magic ?? magic);
  const fitting = usable(base, styles).map(([name, , on]) => ({ name, on: settings.styles?.[name] ?? on }));
  const on = (name) => fitting.some((s) => s.name === name && s.on);

  const hit = [mod, ...(settings.proficient === false ? [] : [{ name: "PB", n: pb }]), ...plus, ...some(ARCHERY, on(ARCHERY) && STYLE_BONUS), ...some("navíc", settings.hit)];

  let dice = settings.dice ?? ((settings.twoHands && base.twoHanded) || base.dice);
  if (!settings.dice && dice && isMonkWeapon(base, monk)) dice = larger(dice, monk.die);
  const flat = /^\d+$/.test(dice ?? "");
  const noModifier = settings.offHand && mod.n > 0 && !styles.has(TWO_WEAPONS);
  const parts = [
    ...(flat ? [{ name: "základ", n: Number(dice) }] : []),
    ...(noModifier ? [] : [mod]),
    ...plus,
    ...some(DUELING, on(DUELING) && STYLE_BONUS),
    ...some(THROWN, on(THROWN) && STYLE_BONUS),
    ...some("navíc", settings.damage),
  ];
  return {
    ability,
    versatile: base.twoHanded ?? null,
    styles: fitting,
    hit: { total: sum(hit), parts: hit },
    damage: dice ? { dice: flat ? null : dice, total: sum(parts), parts, type: base.type, extra: settings.extra ?? "" } : null,
  };
}

// Whether a class gives the character Weapon Mastery. `turn`: the picked classes with their details.
export const knowsMasteries = ({ picks, details }) =>
  picks.some((pick, i) => {
    const features = [...(details[i]?.features || []), ...(details[i]?.subclass?.features || [])];
    return features.some((f) => f.name === "Weapon Mastery" && f.level <= pick.level);
  });
