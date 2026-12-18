// Which weapon a row is about: an ordinary one from the rules data or a magic one from the items,
// recognised in the name the player wrote.

import { matches } from "../rules/classes.js";
import { levelText } from "../spells/details.js";
import { recogniseSpell } from "../spells/names.js";
import { isAttackSpell } from "./spellAttack.js";

export const UNARMED = { name: "Unarmed Strike", source: "", edition: null, ranged: false, simple: true, dice: "1", type: "Bludgeoning", properties: [] };

// Names that mean one weapon. "Meč", "luk" and "kuše" can be more of them.
export const CZECH = [
  ["dyk(a|y|u|ou|e|ami)?", "Dagger"],
  ["kratk(y|e|ym) mec(e|em)?", "Shortsword"],
  ["dlouh(y|e|ym) mec(e|em)?", "Longsword"],
  ["obourucni(m)? mec(e|em)?", "Greatsword"],
  ["rapir(y|em)?", "Rapier"],
  ["savl(e|i)", "Scimitar"],
  ["kratk(y|e|ym) luk(y|em)?", "Shortbow"],
  ["dlouh(y|e|ym) luk(y|em)?", "Longbow"],
  ["rucni kus(e|i)", "Hand Crossbow"],
  ["lehk(a|e|ou) kus(e|i)", "Light Crossbow"],
  ["tezk(a|e|ou) kus(e|i)", "Heavy Crossbow"],
  ["(kratk(a|ou) )?h(ul|oli)", "Quarterstaff"],
  ["kopi", "Spear"],
  ["ostep(y|em)?", "Javelin"],
  ["palcat(y|em)?", "Mace"],
  ["kyj(e|em)?", "Club"],
  ["srp(y|em)?", "Sickle"],
  ["halapartn(a|y|ou)", "Halberd"],
  ["trojzub(ec|ce|cem)", "Trident"],
  ["sekyrk(a|y|ou)", "Handaxe"],
  ["valecn(a|e|ou) seker(a|y|ou)", "Battleaxe"],
  ["obourucni seker(a|y|ou)", "Greataxe"],
  ["valecn(e|ym) kladiv(o|em)", "Warhammer"],
  ["remdih(y|em)?", "Flail"],
  ["bic(e|em)?", "Whip"],
  ["prak(y|em)?", "Sling"],
  ["musket(a|y|ou)", "Musket"],
  ["pistol(e|i)", "Pistol"],
].map(([words, name]) => [new RegExp(`(?:^| )${words}(?: |$)`), name]);

const PROPERTIES = { "2H": "Two-Handed", A: "Ammunition", AF: "Ammunition", BF: "Burst Fire", F: "Finesse", H: "Heavy", L: "Light", LD: "Loading", R: "Reach", RLD: "Reload", S: "Special", T: "Thrown", V: "Versatile" };
const TYPES = { B: "Bludgeoning", P: "Piercing", S: "Slashing", R: "Radiant", N: "Necrotic", F: "Fire", C: "Cold", L: "Lightning", A: "Acid", I: "Poison", T: "Thunder", O: "Force", Y: "Psychic" };
const BOOKS_2024 = new Set(["XPHB", "XDMG", "XMM"]);
const MOST = 60;

const plain = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const code = (ref) => String(ref?.uid ?? ref).split("|")[0];
const editionOf = (item) => (BOOKS_2024.has(item.source) ? "2024" : "2014");

export const czechName = (text) => CZECH.find(([re]) => re.test(plain(text)))?.[1] ?? null;

// the one of the character's edition, else the one found first
const suited = (list, old2014) => list.find((w) => w.edition === (old2014 ? "2014" : "2024")) || list[0] || null;

// A weapon inside a text, as whole words; "short sword" is Shortsword. The first one, and of those
// starting at the same word the longest.
function ordinaryIn(text, weapons) {
  const words = plain(text).split(" ").filter(Boolean);
  const byName = new Map();
  for (const w of weapons) {
    const key = plain(w.name).replaceAll(" ", "");
    byName.set(key, [...(byName.get(key) || []), w]);
  }
  for (let from = 0; from < words.length; from++)
    for (let to = Math.min(words.length, from + 4); to > from; to--) {
      const joined = words.slice(from, to).join("");
      const found = byName.get(joined) || byName.get(joined.replace(/s$/, ""));
      if (found) return found;
    }
  const czech = czechName(text);
  return czech ? weapons.filter((w) => w.name === czech) : [];
}

// What calculation needs to know about a magic weapon: its own die, type and properties over
// those of the ordinary weapon it is made from.
function magicWeapon(item, weapons) {
  const [name, source] = String(item.baseItem ?? "").toLowerCase().split("|");
  const made = weapons.find((w) => w.name.toLowerCase() === name && w.source.toLowerCase() === (source || "phb"));
  const mastery = item.mastery?.length ? code(item.mastery[0]) : made?.mastery;
  return {
    base: {
      name: made?.name ?? item.name,
      source: made?.source ?? item.source,
      edition: editionOf(item),
      ranged: item.type ? code(item.type) === "R" : Boolean(made?.ranged),
      simple: item.weaponCategory ? item.weaponCategory === "simple" : Boolean(made?.simple),
      dice: item.dmg1,
      ...(item.dmg2 && { twoHanded: item.dmg2 }),
      type: TYPES[item.dmgType] ?? made?.type ?? null,
      properties: item.property ? item.property.flatMap((p) => PROPERTIES[code(p)] || []) : made?.properties ?? [],
      ...((item.range || made?.range) && { range: item.range || made.range }),
      ...(mastery && { mastery }),
    },
    magic: Number(item.bonusWeapon) || 0,
    item: item.name,
    source: item.source,
  };
}

const BONUS = /(?<![\d+])\+\s*([1-3])(?!\s*d?\d)/; // not the dice of "+1d6"
const writtenBonus = (text) => Number(BONUS.exec(text ?? "")?.[1] ?? 0);

// "+1 longsword" -> { text: "longsword", bonus: 1 }
export const splitBonus = (text) => ({ text: text.replace(BONUS, "").trim(), bonus: writtenBonus(text) });

// a name without its bonus, brackets and counts: "Dagger +1 (x2)" is "dagger"
const bare = (text) => plain(String(text ?? "").replace(/\([^)]*\)|\+\s*\d+|\b\d+\s*[x×]|[x×]\s*\d+\b|\d+\s*$/gi, " "));

const spellNames = new WeakMap();
function isSpell(text, spells) {
  if (!spells) return false;
  if (!spellNames.has(spells)) spellNames.set(spells, new Set([...spells].map(plain)));
  return spellNames.get(spells).has(bare(text));
}

// The name of a magic weapon inside a text. One of a single word ("Wave") can be anything there,
// so it counts only alone.
const named = (text, name) => (plain(name).includes(" ") ? ` ${plain(text)} `.includes(` ${plain(name)} `) : bare(text) === plain(name));

const isWeapon = (item) => Boolean(item?.name && item.dmg1);

// { base, magic, item: name | null, source } or null. `base`: the one the player picked for the row.
// `spells`: names that are no weapons. `book` and `lines`: the spells, see useSpells.js; the ones with an
// attack or a save and damage give { spell, base, … }.
export function recognise(text, { weapons, items, old2014, base, spells, book, lines }) {
  if (base?.spell) return asWeapon(lines?.find((s) => s.name === base.name && s.source === base.source));
  if (base) {
    const item = items.find((x) => isWeapon(x) && x.name === base.name && x.source === base.source);
    if (item) return withBonus(magicWeapon(item, weapons), text);
    const found = [UNARMED, ...weapons].find((w) => w.name === base.name && w.source === base.source);
    return found ? { base: found, magic: writtenBonus(text), item: null, source: found.source } : null;
  }
  const spell = asWeapon(recogniseSpell(text, book));
  if (spell) return spell;
  if (isSpell(text, spells)) return null;
  const magic = items.filter((x) => isWeapon(x) && named(text, x.name));
  if (magic.length) {
    const longest = Math.max(...magic.map((x) => x.name.length));
    const same = magic.filter((x) => x.name.length === longest);
    return withBonus(magicWeapon(same.find((x) => editionOf(x) === (old2014 ? "2014" : "2024")) || same[0], weapons), text);
  }
  const found = suited(ordinaryIn(text, [...weapons, UNARMED]), old2014);
  return found ? { base: found, magic: writtenBonus(text), item: null, source: found.source } : null;
}

const asWeapon = (spell) =>
  spell && isAttackSpell(spell)
    ? { spell, base: { name: spell.name, source: spell.source, spell: true, edition: spell.edition, properties: [] }, magic: 0, item: null, source: spell.source }
    : null;

const withBonus = (found, text) => ({ ...found, magic: found.magic || writtenBonus(text) });

// Lines to pick from: ordinary weapons, magic ones, then spells, of the ticked books and the character's
// edition (a weapon without one stays). `ticked` null: everything.
export function weaponOptions({ weapons, items, lines: spells = [], ticked, old2014, search }) {
  const czech = czechName(search);
  const order = (a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source);
  const lines = [
    ...[...weapons, UNARMED].sort(order).map((w) => ({ name: w.name, source: w.source, edition: w.edition, base: w, magic: 0, dice: w.dice, type: w.type })),
    ...items.filter(isWeapon).sort(order).map((x) => {
      const { base, magic } = magicWeapon(x, weapons);
      return { name: x.name, source: x.source, edition: base.edition, base, magic, dice: base.dice, type: base.type };
    }),
    ...spells.filter(isAttackSpell).sort(order).map((s) => ({ name: s.name, alias: s.alias, source: s.source, edition: s.edition, magic: 0, dice: levelText(s.level), spell: true })),
  ].filter((l) => [l.name, ...(l.alias || [])].some((name) => matches(name, search)) || l.name === czech);
  const inBooks = lines.filter((l) => !ticked || !l.source || ticked.has(l.source));
  const mine = old2014 ? "2014" : "2024";
  const hasMine = new Set(inBooks.filter((l) => l.edition === mine).map((l) => l.name));
  const shown = ticked ? inBooks.filter((l) => l.edition === mine || !hasMine.has(l.name)) : inBooks;
  return { lines: shown.slice(0, MOST), more: Math.max(0, shown.length - MOST), hidden: lines.length - shown.length };
}
