// Known forms, taking and leaving one, as changes (values) => { field: new text }; {} when there is
// nothing to change. The sheet's own numbers never change, only uses and temporary HP.

import { setUsed } from "../rules/counters.js";
import { readUsed } from "../rules/resources.js";
import { ENDS_CONCENTRATION, readConditions } from "../state/conditions.js";
import { giveTemp, readHp } from "../state/hp.js";
import { readForms, sameForm, storedForms, withForms } from "./stored.js";

const FIELD = "_wildShape";

const knownList = (values) => {
  const { known } = storedForms(values[FIELD]);
  return Array.isArray(known) ? known : [];
};

export const addForms = (lines) => (values) => {
  const have = readForms(values[FIELD]).known;
  const added = lines.filter((l) => !have.some((f) => sameForm(f, l))).map(({ name, source }) => ({ name, source }));
  return added.length ? { [FIELD]: withForms(values[FIELD], { known: [...knownList(values), ...added] }) } : {};
};

export const removeForm = (line) => (values) => {
  const list = knownList(values);
  const kept = list.filter((f) => !f || !sameForm(f, line));
  return kept.length === list.length ? {} : { [FIELD]: withForms(values[FIELD], { known: kept }) };
};

// `form`: { id, kind, name, source, ac, speed, max }; `id` is one click, which counts once.
// `uses`: { id, max, cost } of the resource to spend, or null. {} when there aren't enough left.
export const takeForm = (form, { temp = 0, uses = null }) => (values) => {
  if (readForms(values[FIELD]).form?.id === form.id) return {};
  const changes = {};
  if (uses && uses.max !== Infinity) {
    const used = (readUsed(values._used)[uses.id] || 0) + uses.cost;
    if (used > uses.max) return {};
    changes._used = setUsed(uses.id, used)(values._used);
  }
  const given = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== undefined && v !== null && v !== ""));
  return { [FIELD]: withForms(values[FIELD], { form: given }), ...changes, ...giveTemp(temp)(values) };
};

export const switchStar = (name) => (values) => {
  const { form } = readForms(values[FIELD]);
  if (form?.kind !== "star" || form.name === name) return {};
  return { [FIELD]: withForms(values[FIELD], { form: { ...storedForms(values[FIELD]).form, name } }) };
};

export const leaveForm = () => (values) => (storedForms(values[FIELD]).form ? { [FIELD]: withForms(values[FIELD], { form: null }) } : {});

// What ends the form now, or null. Nothing ends by itself.
export function formEnds(values, old2014) {
  const { form } = readForms(values[FIELD]);
  if (!form) return null;
  const { hp, full } = readHp(values);
  if (hp === 0 && !full) return "0 HP";
  const ending = old2014 && form.kind === "beast" ? ["Unconscious"] : ENDS_CONCENTRATION;
  return readConditions(values).find((c) => ending.includes(c.n))?.n ?? null;
}
