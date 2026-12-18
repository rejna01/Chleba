// A spell in a weapon row: its attack or save, and its damage, with what they are made of.

import { ABILITIES } from "../abilities.js";
import { characterLevel } from "../rules/classes.js";
import { characterNumbers } from "../rules/formulas.js";
import { abilityShort } from "../spells/details.js";

const BASE_DC = 8;

// with a spell attack, or a save and damage; not the ones that attack with a weapon (True Strike)
export const isAttackSpell = (spell) => Boolean(spell.damage && (spell.spellAttack?.length || spell.savingThrow?.length));

const only = (list) => (new Set(list).size === 1 ? list[0] : null);

// The ability written under Spellcasting, else the one all picked classes cast with; null when it can't be told.
export function castingAbility({ values, picks, details }) {
  const words = String(values.spellcastingAbility ?? "").toLowerCase().match(/\p{L}{3,}/gu) || [];
  const written = words.flatMap((word) => ABILITIES.find((a) => a.id.startsWith(word))?.id ?? []);
  if (written.length) return only(written);
  const ofClasses = picks.flatMap((_, i) => details[i]?.ability ?? details[i]?.subclass?.ability ?? []);
  return ABILITIES.find((a) => a.id.startsWith(only(ofClasses) ?? "-"))?.id ?? null;
}

// A cantrip's damage grows with the character's level; null when that isn't known.
function diceOf({ scalingLevelDice, damage }, level) {
  const { scaling } = [scalingLevelDice ?? {}].flat()[0];
  if (!scaling) return damage.dice;
  const from = Math.max(...Object.keys(scaling).map(Number).filter((l) => l <= level));
  return level ? scaling[from] ?? null : null;
}

const sum = (parts) => (parts.some((p) => p.n === null) ? null : parts.reduce((all, p) => all + p.n, 0));
const some = (name, n) => (n ? [{ name, n }] : []);

// The same shape as attack(); `hit.save` is the ability of the save, and the total its DC.
export function spellAttack({ spell, settings, values, picks, details }) {
  const { pb, modifier } = characterNumbers(values);
  const ability = settings.ability ?? castingAbility({ values, picks, details });
  const mod = { name: ABILITIES.find((a) => a.id === ability)?.short ?? "Spellcasting Ability", n: ability ? modifier(ability) : null };
  const save = spell.spellAttack?.length ? null : spell.savingThrow.map(abilityShort).join("/");
  const hit = [...some("základ", save && BASE_DC), mod, { name: "PB", n: pb }, ...some("navíc", settings.hit)];
  const dice = diceOf(spell, characterLevel(values));
  const parts = [...(dice ? [] : [{ name: "Level", n: null }]), ...some("základ", spell.damage.plus), ...(spell.damage.modifier ? [mod] : []), ...some("navíc", settings.damage)];
  const type = spell.damage.type ?? ""; // none: the player chooses it
  return {
    ability,
    styles: [],
    hit: { total: sum(hit), parts: hit, ...(save && { save }) },
    damage: { dice, total: sum(parts), parts, type: type.charAt(0).toUpperCase() + type.slice(1), extra: settings.extra ?? "" },
  };
}
