// Which features of a picked class show, and the player's notes to them (the hidden field
// `_choices`). Notes are kept by class, level and feature, so they come back when a level does.

const itemsOf = (cls, features) =>
  features.map((f) => ({
    level: f.level,
    id: `${cls}:${f.level}:${f.name}`,
    name: f.name,
    book: f.extra ? f.source : null,
    optional: Boolean(f.optional),
    choose: Boolean(f.choose),
    entries: f.entries,
  }));

// `ticked` is the set of books the character uses, or null when the book list isn't known.
export function featureLevels(detail, pick, ticked) {
  const own = itemsOf(detail.name, detail.features);
  const taken = new Set(own.map((i) => i.id)); // "Channel Divinity" of a Paladin and of an oath
  const fromSubclass = itemsOf(detail.name, detail.subclass?.features || []).map((i) =>
    taken.has(i.id) ? { ...i, id: `${i.id} (${detail.subclass.name})` } : i,
  );
  const items = [...own.filter((i) => !i.book || !ticked || ticked.has(i.book)), ...fromSubclass];
  const levels = new Map();
  for (const { level, ...item } of items) levels.set(level, [...(levels.get(level) || []), item]);
  return [...levels]
    .sort(([a], [b]) => a - b)
    .map(([level, list]) => ({ level, ahead: level > pick.level, items: list }));
}

export const needsSubclass = (detail, pick) =>
  !detail.subclass && Boolean(detail.subclassLevel) && pick.level >= detail.subclassLevel;

export function readChoices(values) {
  try {
    const stored = JSON.parse(values._choices);
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
    return Object.fromEntries(Object.entries(stored).filter(([, note]) => typeof note === "string"));
  } catch {
    return {};
  }
}

export function choiceSave(values, id, text) {
  const { [id]: _old, ...others } = readChoices(values);
  return JSON.stringify(text.trim() ? { ...others, [id]: text } : others);
}
