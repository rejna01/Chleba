// Weapon rows: what the cells say, what they would say by the rules, and the hidden field `_weapons`:
// { [row]: { base: { name, source, spell? }, as, ability?, proficient?, twoHands?, offHand?, styles?, magic?,
// hit?, damage?, dice?, extra?, mastery? } }, only what differs from the automatic. `as`: the
// name the row had then. What isn't understood stays there.

import { ABILITIES } from "../abilities.js";
import { attack } from "./attack.js";
import { recognise } from "./names.js";
import { spellAttack } from "./spellAttack.js";

const FIELD = "_weapons";
const CELLS = { name: "weaponName", hit: "weaponAttackBonus", damage: "weaponDamage", notes: "weaponNotes" };
const MOST_BONUS = 99;

const str = (v) => (v == null ? "" : String(v));
const filled = (v) => Boolean(str(v).trim());
const object = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
const text = (v) => typeof v === "string" && filled(v);
const bonus = (v) => Number.isInteger(v) && Math.abs(v) <= MOST_BONUS;

export const isDice = (v) => /^\d{1,2}d\d{1,3}$/.test(v ?? "");
export const cellId = (cell, i) => `${CELLS[cell]}${i}`;

function stored(raw) {
  try {
    return object(JSON.parse(raw)) || {};
  } catch {
    return {};
  }
}

// settings with only what is valid and says something
export function tidy(s) {
  if (!object(s) || !object(s.base) || !text(s.base.name) || typeof s.base.source !== "string") return null;
  const styles = Object.fromEntries(Object.entries(object(s.styles) || {}).filter(([, on]) => typeof on === "boolean"));
  return {
    base: { name: s.base.name, source: s.base.source, ...(s.base.spell === true && { spell: true }) },
    ...(text(s.as) && { as: s.as }),
    ...(ABILITIES.some((a) => a.id === s.ability) && { ability: s.ability }),
    ...(s.proficient === false && { proficient: false }),
    ...(s.twoHands === true && { twoHands: true }),
    ...(s.offHand === true && { offHand: true }),
    ...(Object.keys(styles).length && { styles }),
    ...(bonus(s.magic) && { magic: s.magic }),
    ...(bonus(s.hit) && s.hit && { hit: s.hit }),
    ...(bonus(s.damage) && s.damage && { damage: s.damage }),
    ...(typeof s.dice === "string" && isDice(s.dice.trim()) && { dice: s.dice.trim() }),
    ...(text(s.extra) && { extra: s.extra.trim() }),
    ...(typeof s.mastery === "boolean" && { mastery: s.mastery }),
  };
}

export const readWeapons = (raw) =>
  Object.fromEntries(
    Object.entries(stored(raw))
      .filter(([i]) => /^[1-9]\d*$/.test(i))
      .map(([i, s]) => [i, tidy(s)])
      .filter(([, s]) => s),
  );

// "8", "+8" or "1d20+8"; null for everything else
export function readNumber(cell) {
  const found = /^\s*(?:1d20\s*(?=[+\-−]))?([+\-−]?)\s*(\d{1,2})\s*$/i.exec(str(cell));
  return found ? Number(found[2]) * (found[1] === "-" || found[1] === "−" ? -1 : 1) : null;
}

// "DC 15", "DC 15 dex" or "DC 15 Int/Con"; null for everything else
const DC = /^\s*DC\s*(\d{1,2})(?:\s+(\p{L}+(?:\/\p{L}+)*))?\s*$/iu;
export const readDc = (cell) => Number(DC.exec(str(cell))?.[1] ?? NaN) || null;

const signed = (n) => (n < 0 ? `-${-n}` : `+${n}`);

// the number in the form the cell had before; `hit` from attack() or spellAttack()
export function writeHit({ total, save }, before) {
  if (total === null) return null;
  if (save) {
    const ability = DC.exec(str(before))?.[2];
    const another = ability && !ability.toLowerCase().startsWith(save.toLowerCase());
    return readDc(before) === null || another ? `DC ${total} ${save}` : str(before).trim().replace(/\d+/, total);
  }
  if (readNumber(before) !== null && /d/i.test(before)) return `1d20${signed(total)}`;
  return /^\s*\d+\s*$/.test(str(before)) ? String(total) : signed(total);
}

export function damageText(damage) {
  if (!damage || damage.total === null) return null;
  const { dice, total, type, extra } = damage;
  const number = dice ? `${dice}${total ? signed(total) : ""}` : String(Math.max(0, total));
  return [number, type].filter(Boolean).join(" ") + (filled(extra) ? ` + ${extra.trim().replace(/^\+\s*/, "")}` : "");
}

export const notesText = (base, knowsMastery) =>
  [
    ...(knowsMastery && base.mastery ? [base.mastery] : []),
    ...base.properties.map((p) => (base.range && (p === "Thrown" || p === "Ammunition") ? `${p} (${base.range})` : p)),
  ].join(", ");

// "1d8+5" of a damage cell that says nothing more than its type (and the weapon's own extra)
function readDamage(cell, extra) {
  const tail = filled(extra) ? ` + ${extra.trim().replace(/^\+\s*/, "")}` : "";
  const whole = str(cell).trimEnd();
  const own = tail && whole.endsWith(tail) ? whole.slice(0, -tail.length) : whole;
  const found = /^[ \t]*(\d+(?:d\d+)?)[ \t]*(?:([+-])[ \t]*(\d+))?(?:[ \t]+\p{L}+)?[ \t]*$/u.exec(own.trimEnd());
  return found ? `${found[1]}${Number(found[3]) ? found[2] + found[3] : ""}` : null;
}

const sameWeapon = (a, b) => !a.spell === !b.spell && (a.item ?? a.base.name) === (b.item ?? b.base.name);
const sameName = (a, b) => str(a).trim().toLowerCase() === str(b).trim().toLowerCase();

// The weapon of a row: by its settings while it has the name they were made for, or one that means
// the same weapon; else by the name.
function weaponOf(name, settings, data) {
  if (!filled(name)) return { found: null, linked: false };
  const byName = recognise(name, data);
  const chosen = settings && recognise(name, { ...data, base: settings.base });
  const linked = Boolean(chosen) && ((byName && sameWeapon(byName, chosen)) || sameName(settings.as, name));
  return { found: linked ? chosen : byName, linked };
}

// The numbers of a weapon or a spell that recognise() found.
export const numbersOf = (found, settings, data) =>
  found.spell ? spellAttack({ ...data, spell: found.spell, settings }) : attack({ ...data, base: found.base, magic: found.magic, settings });

// `data`: see useWeapons.js. `hit` and `damage` are the texts by the
// rules, `offers` the ones that differ from what a row set in the window says.
export function weaponRow(i, data) {
  const { values } = data;
  const cell = (name) => str(values[cellId(name, i)]);
  const all = readWeapons(values[FIELD])[i];
  const { found, linked } = weaponOf(cell("name"), all, data);
  const settings = linked ? all : {};
  if (!found) return { name: cell("name"), found, linked, settings, hit: null, damage: null, offers: { hit: null, damage: null } };
  const result = numbersOf(found, settings, data);
  const hit = writeHit(result.hit, cell("hit"));
  const damage = damageText(result.damage);
  const written = { hit: (result.hit.save ? readDc : readNumber)(cell("hit")), damage: readDamage(cell("damage"), settings.extra) };
  return {
    name: cell("name"),
    found,
    linked,
    settings,
    hit,
    damage,
    offers: {
      hit: linked && hit !== null && written.hit !== null && written.hit !== result.hit.total ? hit : null,
      damage: linked && damage !== null && written.damage !== null && written.damage !== readDamage(damage, settings.extra) ? damage : null,
    },
  };
}

// Whether a new name ends the row's settings: none, or one of another weapon. After an unknown
// name they only don't count, the window can take them up again.
export function forgetsWeapon(i, name, data) {
  const settings = readWeapons(data.values[FIELD])[i];
  if (!settings) return false;
  return !filled(name) || Boolean(recognise(name, data) && !weaponOf(name, settings, data).linked);
}

// what the window saw of a row, to know that nobody has changed it meanwhile
export const rowCells = (i, values) => ({
  ...Object.fromEntries(Object.keys(CELLS).map((c) => [c, str(values[cellId(c, i)])])),
  stored: JSON.stringify(stored(values[FIELD])[i]),
});

export const sameRow = (i, values, seen) => JSON.stringify(rowCells(i, values)) === JSON.stringify(seen);

function written(i, { settings, name, cells = {} }, values) {
  const all = { ...stored(values[FIELD]), [i]: tidy(settings) };
  const given = { name, ...cells };
  // all of them, also the same: the server refuses the save when one has changed there meanwhile
  const texts = Object.keys(CELLS).map((cell) => [cellId(cell, i), given[cell] ?? str(values[cellId(cell, i)])]);
  return { ...Object.fromEntries(texts), [FIELD]: JSON.stringify(all) };
}

// Changes for useSheetState: (values) => { field: text }. Nothing when the row isn't as it was seen.
export const setRow = (i, row) => (values) => (sameRow(i, values, row.seen) ? written(i, row, values) : {});

export function firstFree(values) {
  let i = 1;
  while (Object.keys(CELLS).some((c) => filled(values[cellId(c, i)]))) i += 1;
  return i;
}

export const addWeapon = (row) => (values) => written(firstFree(values), row, values);

export const clearRow = (i) => (values) => {
  const { [i]: old, ...rest } = stored(values[FIELD]);
  return old === undefined ? {} : { [FIELD]: JSON.stringify(rest) };
};
