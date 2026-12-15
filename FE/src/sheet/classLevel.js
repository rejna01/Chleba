// Class and level are two boxes on the new sheet but one stored text ("Ranger 9"): the old sheet
// shows that text and the DM Screen reads it. The `level` field holds the level only when it can't
// be a part of the text (several classes, or a level that isn't a number).

const str = (v) => (v == null ? "" : String(v));
const LEVEL = /^\d{1,2}$/;
const ENDS_WITH_LEVEL = /^(.*?)[\s,&/–-]*(?:\(\s*(?:lvl?\.?|level)?\s*(\d{1,2})\s*\)|(?:\b(?:lvl?\.?|level)\s*)?(\d{1,2}))$/is;

// One class with its level at the end, however the player wrote it; null for anything else.
export function splitClass(text) {
  const m = ENDS_WITH_LEVEL.exec(str(text).trim());
  if (!m || /\d/.test(m[1])) return null;
  return { cls: m[1], level: m[2] || m[3] };
}

export function withClassSplit(values) {
  const parts = splitClass(values.classAndLevel);
  return parts ? { ...values, classAndLevel: parts.cls, level: parts.level } : values;
}

// The fields to save when the player changes one of the two boxes.
export function classSaves(values, id, value) {
  const shown = withClassSplit(values);
  const typed = id === "classAndLevel" ? splitClass(value) : null; // "Druid 3" typed as the class
  const cls = typed ? typed.cls : str(id === "classAndLevel" ? value : shown.classAndLevel).trim();
  const level = typed ? typed.level : str(id === "level" ? value : shown.level).trim();
  const oneText = !/\d/.test(cls) && (level === "" || LEVEL.test(level));
  const next = oneText
    ? { classAndLevel: [cls, level].filter(Boolean).join(" "), level: "" }
    : { classAndLevel: cls, level };
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== str(values[k])));
}
