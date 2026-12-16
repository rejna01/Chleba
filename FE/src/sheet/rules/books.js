// Which books a character uses (the hidden field `_books`). Classes, subclasses and feats are
// offered only from these; nothing already picked depends on them.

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

export const tickedBooks = (values, index) => new Set(storedBooks(values) ?? defaultBooks(index));

export function toggleBook(ticked, code) {
  const next = new Set(ticked);
  if (!next.delete(code)) next.add(code);
  return next;
}

export const booksValue = (ticked) => JSON.stringify([...ticked].sort());

const counted = (n, one, few, many) => n && `${n} ${n === 1 ? one : n < 5 ? few : many}`;

export const bookContents = (book) =>
  [
    counted(book.classes, "třída", "třídy", "tříd"),
    counted(book.subclasses, "podtřída", "podtřídy", "podtříd"),
    counted(book.feats, "feat", "featy", "featů"),
  ]
    .filter(Boolean)
    .join(", ");

// "Player's Handbook (2024)" already says the edition
export const origin = (book, edition) => (edition && !book.includes(edition) ? `${book} · ${edition}` : book);
