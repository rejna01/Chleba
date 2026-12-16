// "Dopočítat": ability modifiers, saving throws and skills from scores and proficiency marks.
// Same rules and field ids as the old sheet (derivedFields in FE/src/dnd/DND_Denik.jsx).
import { ABILITIES, bonusId, saveId, profId } from "./abilities.js";

const int = (v, fallback) => {
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? fallback : n;
};

// Every derived field as a number: { fieldId: n }.
export function derived(values) {
  const v = values || {};
  const out = {};
  const set = (id, n) => {
    out[id] = n;
  };
  const prof = int(v.proeficiencyBonus, 0);
  const withProf = (mod, mark) => mod + Math.round((parseFloat(v[mark]) || 0) * prof);

  for (const a of ABILITIES) {
    const mod = Math.floor((int(v[a.id], 10) - 10) / 2);
    set(bonusId(a.id), mod);
    set(saveId(a.id), withProf(mod, profId(a.id)));
    for (const skill of a.skills) set(skill, withProf(mod, profId(skill)));
  }
  return out;
}

// Returns { fieldId: newValue } for derived fields whose value would change.
export function calculate(values) {
  const all = Object.entries(derived(values)).map(([id, n]) => [id, String(n)]);
  return Object.fromEntries(all.filter(([id, s]) => (values?.[id] ?? "") !== s));
}
