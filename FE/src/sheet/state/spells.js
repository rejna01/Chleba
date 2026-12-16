// The spells written in the sheet's spell rows, found in the spell data the tooltips use.

import { matchEntities } from "../matchEntities.js";
import { isChecked } from "../values.js";

const ROW = /^(?:cantrips|spellLevel([1-9])Spells)(\d+)$/;

// [{ name, level, prepared, ticked, spell }]: `spell` is null for a name the data doesn't know,
// `ticked` is the row's mark for concentration. Each spell is there once, at its first row.
export function spellsOnSheet(values, matchers) {
  const rows = Object.keys(values)
    .map((id) => ({ id, row: ROW.exec(id) }))
    .filter(({ id, row }) => row && String(values[id] ?? "").trim())
    .map(({ id, row }) => ({ id, level: Number(row[1] || 0), n: Number(row[2]) }))
    .sort((a, b) => a.level - b.level || a.n - b.n);
  const found = new Map();
  for (const { id, level } of rows) {
    const text = String(values[id]).trim();
    const known = matchEntities(text, matchers).flatMap((part) => (part.entity ? [part.entity.entity] : []));
    const marks = { prepared: isChecked(values[`${id}Prepared`]), ticked: isChecked(values[`${id}Concentration`]) };
    for (const spell of known.length ? known : [null]) {
      const name = spell?.name ?? text;
      const before = found.get(name.toLowerCase());
      if (before) {
        before.prepared ||= marks.prepared;
        before.ticked ||= marks.ticked;
      } else found.set(name.toLowerCase(), { name, level, ...marks, spell });
    }
  }
  return [...found.values()];
}

export const concentrationSpells = (values, matchers) =>
  spellsOnSheet(values, matchers)
    .filter((s) => s.ticked || s.spell?.duration?.some((d) => d.concentration))
    .map((s) => s.name);
