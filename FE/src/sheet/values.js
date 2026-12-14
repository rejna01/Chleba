// How stored values are read and changed by the sheet's controls.
// Formats are the old sheet's, so old data and the DM Screen adapter keep working.

const str = (v) => (v == null ? "" : String(v));

// Same rule as checked() in BE_dnd/adapter/toDoc.js: non-empty and not a zero number.
export function isChecked(v) {
  const t = str(v).trim();
  return t !== "" && parseFloat(t) !== 0;
}

// Proficiency marks: "0.0" none, "1.0" proficient, "2.0" expertise.
export function nextCheck3(v, click) {
  const t = str(v);
  if (click === "double") return t === "2.0" ? "0.0" : "2.0";
  return t === "1.0" ? "0.0" : "1.0";
}

export const nextCheck = (v) => (isChecked(v) ? "0.0" : "1.0");
export const nextInspiration = (v) => (isChecked(v) ? "" : "1");

const WHOLE = /^\d+$/;

// Spell slots as diamonds; null when the stored values aren't plain whole numbers.
export function slotInfo(total, expended) {
  const t = str(total).trim();
  const e = str(expended).trim() || "0";
  if (!WHOLE.test(t) || !WHOLE.test(e)) return null;
  const n = Number(t);
  return { total: n, expended: Math.min(Number(e), n) };
}

// Row numbers of a numbered list (weaponName1, weaponName2, …): at least minCount,
// and up to the highest row that holds something.
export function listSlots(values, prefix, minCount) {
  const re = new RegExp(`^${prefix}(\\d+)$`);
  let max = minCount;
  for (const [k, v] of Object.entries(values || {})) {
    const m = re.exec(k);
    if (m && str(v).trim() !== "") max = Math.max(max, Number(m[1]));
  }
  return Array.from({ length: max }, (_, i) => i + 1);
}
