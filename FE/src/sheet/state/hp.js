// Damage, healing, temporary HP and the modifier of the maximum, as changes of the stored fields:
// each function returns (values) => { field: new text }, {} when there is nothing to change.
// Players write HP in their own ways ("68/36", "-9"): such a value is never counted with.

import { readForms, storedForms, withForms } from "../forms/stored.js";
import { isChecked } from "../values.js";

const HP = "currentHitPoints";
const MAX = "currentHitPointsMaximum";
const TEMP = "temporaryHitPoints";
const MOD = "_hpMaxMod";
const FORMS = "_wildShape";
export const DEATH_SAVES = ["Success", "Failure"].flatMap((kind) => [1, 2, 3].map((n) => `deathSavesCheckbox${kind}${n}`));

const textIn = (values, id) => String(values[id] ?? "").trim();
const whole = (text) => (/^\d{1,5}$/.test(text) ? Number(text) : null);
const isAmount = (n) => Number.isInteger(n) && n > 0;

// `top` is the maximum with the modifier; `problems` are the fields that can't be read; `form` is
// a beast with its own HP (2014), or null
export function readHp(values) {
  const modText = textIn(values, MOD);
  const mod = /^[+-]?\d{1,4}$/.test(modText) ? Number(modText) : 0;
  const max = whole(textIn(values, MAX));
  const top = max === null ? null : Math.max(0, max + mod);
  const tempText = textIn(values, TEMP);
  const temp = /^(?:-+|0\/0)?$/.test(tempText) ? 0 : whole(tempText);
  const full = textIn(values, HP) === ""; // as on the DM Screen
  const hp = full ? top : whole(textIn(values, HP));
  const problems = [
    ...(hp === null ? [HP] : []),
    ...(temp === null ? [TEMP] : []),
    ...(max === null && textIn(values, MAX) ? [MAX] : []),
  ];
  const { form } = readForms(values[FORMS]);
  return { hp, full, temp, max, top, mod, problems, form: form?.max ? { name: form.name, hp: form.hp, max: form.max } : null };
}

function toHp(values, hp, next) {
  if (next === hp) return {};
  const revived = hp === 0 ? DEATH_SAVES.filter((id) => isChecked(values[id])) : [];
  return { [HP]: String(next), ...Object.fromEntries(revived.map((id) => [id, "0.0"])) };
}

// a beast without HP ends; full HP aren't stored
function toForm(values, form, next) {
  if (next === form.hp) return {};
  const { hp: _, ...stored } = storedForms(values[FORMS]).form;
  return { [FORMS]: withForms(values[FORMS], { form: next <= 0 ? null : next < form.max ? { ...stored, hp: next } : stored }) };
}

// temporary HP first, then the beast's own, the rest is the character's
export const damage = (n) => (values) => {
  const { hp, temp, form } = readHp(values);
  if (!isAmount(n) || temp === null) return {};
  const fromTemp = Math.min(n, temp);
  const fromForm = Math.min(n - fromTemp, form?.hp ?? 0);
  const left = n - fromTemp - fromForm;
  if (hp === null && (left || !form)) return {};
  return {
    ...(fromTemp && { [TEMP]: temp === fromTemp ? "" : String(temp - fromTemp) }),
    ...(form && toForm(values, form, form.hp - fromForm)),
    ...(left && toHp(values, hp, Math.max(0, hp - left))),
  };
};

export const heal = (n) => (values) => {
  const { hp, top, form } = readHp(values);
  if (isAmount(n) && form) return toForm(values, form, Math.min(form.max, form.hp + n));
  if (!isAmount(n) || hp === null) return {};
  return toHp(values, hp, Math.max(hp, Math.min(hp + n, top ?? Infinity)));
};

// they never add up
export const giveTemp = (n) => (values) => {
  const { temp } = readHp(values);
  return !isAmount(n) || temp === null || n <= temp ? {} : { [TEMP]: String(n) };
};

// `alsoCurrent`: a higher maximum adds the same to current HP, a lower one cuts them to it
export const setMaxMod = (n, { alsoCurrent }) => (values) => {
  const { hp, full, max, mod } = readHp(values);
  if (!Number.isInteger(n) || n === mod) return {};
  const changed = { [MOD]: n ? String(n) : "" };
  if (!alsoCurrent || hp === null || full) return changed;
  const top = max === null ? hp : Math.max(0, max + n);
  return { ...changed, ...toHp(values, hp, n > mod ? hp + n - mod : Math.min(hp, top)) };
};

// 2024 stops at 30
export const saveDc = (damageTaken, old2014) => {
  const dc = Math.max(10, Math.floor(damageTaken / 2));
  return old2014 ? dc : Math.min(30, dc);
};

// "HP 39 → 35"; "" when nothing changed
export function hpChange(before, after) {
  const a = readHp(before);
  const b = readHp(after);
  const said = ([name, key]) => (a[key] === b[key] ? "" : `${name} ${a[key] ?? "?"} → ${b[key] ?? "?"}`);
  const beast = a.form && a.form.hp !== b.form?.hp && `${a.form.name} ${b.form ? `${a.form.hp} → ${b.form.hp}` : "končí"}`;
  return [said(["Temp HP", "temp"]), beast, said(["Max HP", "top"]), said(["HP", "hp"])].filter(Boolean).join(" · ");
}
