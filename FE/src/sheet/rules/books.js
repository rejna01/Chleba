// Which books a character uses (the hidden field `_books`). Classes, subclasses and feats are
// offered only from these; nothing already picked depends on them.

// In a choice made when books with creatures only were listed too. Without it they follow the default,
// so an older choice doesn't hide every wolf.
const WITH_CREATURES = "*";

export const creaturesOnly = (b) => Boolean(b.creatures) && !b.classes && !b.subclasses && !b.feats;

const standard = (b) => b.name && b.code !== "WoW" && !b.name.startsWith("Plane Shift");
export const defaultBooks = (index) => index.books.filter(standard).map((b) => b.code);

function storedBooks(values) {
  try {
    const list = JSON.parse(values._books);
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : null;
  } catch {
    return null;
  }
}

export function tickedBooks(values, index) {
  const stored = storedBooks(values);
  if (!stored) return new Set(defaultBooks(index));
  if (stored.includes(WITH_CREATURES)) return new Set(stored.filter((code) => code !== WITH_CREATURES));
  return new Set([...stored, ...index.books.filter((b) => standard(b) && creaturesOnly(b)).map((b) => b.code)]);
}

export function toggleBook(ticked, code) {
  const next = new Set(ticked);
  if (!next.delete(code)) next.add(code);
  return next;
}

export const booksValue = (ticked, index) =>
  JSON.stringify([...new Set([...ticked, ...(index.books.some(creaturesOnly) ? [WITH_CREATURES] : [])])].sort());

const counted = (n, one, few, many) => n && `${n} ${n === 1 ? one : n < 5 ? few : many}`;

export const bookContents = (book) =>
  [
    counted(book.classes, "třída", "třídy", "tříd"),
    counted(book.subclasses, "podtřída", "podtřídy", "podtříd"),
    counted(book.feats, "feat", "featy", "featů"),
    counted(book.species, "druh", "druhy", "druhů"),
    counted(book.backgrounds, "background", "backgroundy", "backgroundů"),
    counted(book.spells, "kouzlo", "kouzla", "kouzel"),
    counted(book.creatures, "příšera", "příšery", "příšer"),
  ]
    .filter(Boolean)
    .join(", ");

// "Player's Handbook (2024)" already says the edition
export const origin = (book, edition) => (edition && !book.includes(edition) ? `${book} · ${edition}` : book);
