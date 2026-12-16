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

const CHECK_SUFFIX = /^(Prepared|Concentration|Ritual|Material)$/;

// Row numbers of a numbered list (weaponName1, weaponDamage1, …): at least minCount, and up to
// the highest row where any of its fields holds something (a mark counts only when ticked).
// prefixes: one prefix or several ("weaponName", "weaponDamage", …); a row field is
// prefix + number + optional suffix (spellLevel1Spells3Range).
export function listSlots(values, prefixes, minCount) {
  const list = Array.isArray(prefixes) ? prefixes : [prefixes];
  const re = new RegExp(`^(${list.join("|")})(\\d+)([A-Za-z]*)$`);
  let max = minCount;
  for (const [k, val] of Object.entries(values || {})) {
    const m = re.exec(k);
    if (!m) continue;
    const filled = CHECK_SUFFIX.test(m[3]) ? isChecked(val) : str(val).trim() !== "";
    if (filled) max = Math.max(max, Number(m[2]));
  }
  return Array.from({ length: max }, (_, i) => i + 1);
}

// The rows to show when the player asked for `wanted` of them: filled ones always stay, so only
// empty rows at the end can be taken back.
export function rowState(values, prefixes, minCount, wanted) {
  const filled = listSlots(values, prefixes, minCount).length;
  const count = Math.max(filled, wanted);
  return { rows: Array.from({ length: count }, (_, i) => i + 1), canRemove: count > filled };
}

// What a text field saves when it loses focus: only a change the player typed, and only when
// editing is allowed. Without typing, a value changed meanwhile (by the DM) must not be overwritten.
export function blurSave({ typed, editable, draft, stored }) {
  if (!typed || !editable || draft === stored) return null;
  return draft;
}

// Length used to size a big number so that long text ("14 (8+prof+wis)") still fits its box.
export const fitChars = (value) => Math.max(2, String(value ?? "").trim().length);

// Text to show for a stored name or title; "" for anything that isn't text or a number.
export const textOf = (v) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

// null when it isn't clear which number is meant: "3 (16)"; a signed one is the modifier: "16 (+3)"
export const numberIn = (text, max) => {
  if (String(text ?? "").match(/(?<![+\-−\d])\d+/g)?.length !== 1) return null;
  const n = Number(/^\s*(\d{1,2})(?!\d)/.exec(text ?? "")?.[1]);
  return n >= 1 && n <= max ? n : null;
};
