// Which features of a picked class show, and the player's notes to them (the hidden field
// `_choices`). Notes are kept by class, level and feature, so they come back when a level does.

// higher scores or a feat, see the Level up window
const INCREASE = "Ability Score Improvement";
export const BOON = "Epic Boon";
export const isIncrease = (f) => f.name === INCREASE || f.name === BOON;

const itemsOf = (cls, features) =>
  features.map((f) => ({
    level: f.level,
    id: `${cls}:${f.level}:${f.name}`,
    name: f.name,
    book: f.extra ? f.source : null,
    optional: Boolean(f.optional),
    choose: Boolean(f.choose) || isIncrease(f),
    ...(isIncrease(f) && { increase: true }),
    entries: f.entries,
    ...(f.kinds && { kinds: f.kinds }),
  }));

// `ticked` is the set of books the character uses, or null when the book list isn't known.
export function featureLevels(detail, pick, ticked) {
  const items = [
    ...itemsOf(detail.name, detail.features).filter((i) => !i.book || !ticked || ticked.has(i.book)),
    // subclasses share names ("Bonus Proficiencies"), also with their class ("Channel Divinity")
    ...itemsOf(detail.name, detail.subclass?.features || []).map((i) => ({
      ...i,
      id: `${i.id} (${detail.subclass.name})`,
      ofSubclass: true,
    })),
  ];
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

// The stored text with these notes ({ id: text }) written into it; an empty one is removed.
export function withNotes(raw, notes) {
  if (!Object.keys(notes).length) return raw;
  const all = { ...readChoices({ _choices: raw }), ...notes };
  return JSON.stringify(Object.fromEntries(Object.entries(all).filter(([, text]) => text.trim())));
}
