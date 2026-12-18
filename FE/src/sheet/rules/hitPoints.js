// Hit points gained with a level.
import { foundFeats, hasSameName } from "./feats.js";

const mod = (score) => Math.floor((score - 10) / 2);
const DWARF = /\bdwar(f|ves|ven)\b|trpasl[ií]/i;
const TOUGH_KIND = /stensia/i; // a human with a trait that does the same as the feat
const OTHER_DWARF = /mountain|shield|duergar|gr[ae]y|warding/i; // these don't have it

// What gives HP besides the dice and Con: [{ name, total }], the total for all levels so far.
export function hpExtras({ values, feats, index, picks, details, level }) {
  const race = String(values.race ?? "");
  const found = index ? foundFeats(index, values, feats) : [];
  const has = (name) => hasSameName(name, feats) || hasSameName(name, found);
  const draconic = picks
    .filter((p, i) => details[i]?.subclass?.features.some((f) => f.name === "Draconic Resilience" && f.level <= p.level))
    .map((p) => p.level);
  return [
    ...(has("Tough") || TOUGH_KIND.test(race) ? [{ name: "Tough", total: 2 * level }] : []),
    ...(has("Boon of Fortitude") ? [{ name: "Boon of Fortitude", total: 40 }] : []),
    ...(DWARF.test(race) && !OTHER_DWARF.test(race) ? [{ name: "Dwarf", total: level }] : []),
    ...(draconic.length ? [{ name: "Draconic Resilience", total: draconic[0] }] : []),
  ];
}

// `level`: the character's before; a higher Con modifier counts for those levels too. `roll` is
// the player's, null for the average; `extras` as above, but only what this level adds.
export function hpGain({ die, roll, conScore, oldConScore, level, extras }) {
  const base = roll ?? (die ? die / 2 + 1 : null);
  if (base === null || conScore === null) return null;
  const con = mod(conScore);
  const conGain = oldConScore === null ? 0 : (con - mod(oldConScore)) * level;
  const added = extras.filter((e) => e.total > 0);
  const parts = [
    base,
    con && `${con < 0 ? "−" : "+"} ${Math.abs(con)} Con${base + con < 1 ? ", nejméně 1" : ""}`,
    ...added.map((e) => `+ ${e.total} ${e.name}`),
    conGain > 0 && `+ ${conGain} za vyšší Con`,
  ];
  return {
    gain: Math.max(1, base + con) + added.reduce((sum, e) => sum + e.total, 0),
    conGain,
    parts: parts.filter(Boolean).join(" "),
  };
}
