import { test } from "node:test";
import assert from "node:assert/strict";
import { bookContents, booksValue, creaturesOnly, defaultBooks, tickedBooks, toggleBook } from "./books.js";

const index = {
  books: [
    { code: "WoW", name: "World of Warcraft" },
    { code: "XPHB", name: "Player's Handbook (2024)" },
    { code: "PSK", name: "Plane Shift: Kaladesh" },
    { code: "PHB", name: "Player's Handbook (2014)" },
    { code: "UAx", name: null },
  ],
  classes: [],
};

const WITH = { books: [{ code: "MM", name: "Manual", creatures: 5 }] };

test("a choice made from rules data without creatures isn't marked as one with them", () => {
  assert.equal(booksValue(new Set(["PHB"]), index), '["PHB"]');
});

test("the default leaves out World of Warcraft, Plane Shift and books without a name", () => {
  assert.deepEqual(defaultBooks(index), ["XPHB", "PHB"]);
  assert.deepEqual([...tickedBooks({}, index)], ["XPHB", "PHB"]);
  assert.deepEqual([...tickedBooks({ _books: "" }, index)], ["XPHB", "PHB"]);
});

test("the player's own choice, even an empty one", () => {
  assert.deepEqual([...tickedBooks({ _books: '["PSK"]' }, index)], ["PSK"]);
  assert.equal(tickedBooks({ _books: "[]" }, index).size, 0);
});

test("a damaged choice is the default", () => {
  for (const raw of ["{oops", "5", "null", '{"a":1}'])
    assert.deepEqual([...tickedBooks({ _books: raw }, index)], ["XPHB", "PHB"], raw);
});

test("toggling keeps the others, also a book the data no longer has", () => {
  const ticked = tickedBooks({ _books: '["OLD","PHB"]' }, index);
  assert.equal(booksValue(toggleBook(ticked, "WoW"), WITH), '["*","OLD","PHB","WoW"]');
  assert.equal(booksValue(toggleBook(ticked, "PHB"), WITH), '["*","OLD"]');
  assert.deepEqual([...ticked], ["OLD", "PHB"]);
});

test("an older choice gets the usual books with creatures only, a newer one decides itself", () => {
  const books = [
    { code: "PHB", name: "Handbook", classes: 1, creatures: 3 }, { code: "MM", name: "Manual", creatures: 5 },
    { code: "TCE", name: "Cauldron", feats: 1, creatures: 2 }, { code: "PSK", name: "Plane Shift: X", creatures: 1 }, { code: "UAx", name: null, creatures: 1 },
  ];
  const ticked = (raw) => [...tickedBooks({ _books: raw }, { books })];
  assert.deepEqual(ticked('["PHB"]'), ["PHB", "MM"]);
  assert.deepEqual(ticked('["*","PHB"]'), ["PHB"]);
  assert.deepEqual(ticked(booksValue(toggleBook(new Set(ticked('["PHB"]')), "MM"), { books })), ["PHB"]);
});

test("bookContents uses Czech plurals and leaves out nothing-of-that", () => {
  assert.equal(bookContents({ classes: 12, subclasses: 48, feats: 77 }), "12 tříd, 48 podtříd, 77 featů");
  assert.equal(bookContents({ classes: 1, subclasses: 2, feats: 0 }), "1 třída, 2 podtřídy");
  assert.equal(bookContents({ classes: 4, subclasses: 1, feats: 1 }), "4 třídy, 1 podtřída, 1 feat");
  assert.equal(bookContents({ classes: 0, subclasses: 0, feats: 3 }), "3 featy");
  assert.deepEqual([1, 2, 12].map((creatures) => bookContents({ creatures })), ["1 příšera", "2 příšery", "12 příšer"]);
  assert.deepEqual([1, 2, 12].map((spells) => bookContents({ spells })), ["1 kouzlo", "2 kouzla", "12 kouzel"]);
});

test("books that came with species and backgrounds change nothing in older choices", () => {
  const book = (code, more) => ({ code, name: code, classes: 0, subclasses: 0, feats: 0, spells: 0, creatures: 0, ...more });
  const old = [book("PHB", { classes: 1 }), book("MM", { creatures: 5 }), book("SCAG", { subclasses: 1 })];
  const index = { books: [book("PHB", { classes: 1, species: 9 }), book("MM", { creatures: 5, species: 2 }), old[2], book("AAG", { species: 2, backgrounds: 1 })] };
  for (const stored of [["PHB"], ["PHB", "*"], ["MM", "PHB"]]) {
    const values = { _books: JSON.stringify(stored) };
    assert.deepEqual([...tickedBooks(values, index)].sort(), [...tickedBooks(values, { books: old })].sort());
  }
  assert.ok(tickedBooks({}, index).has("AAG")); // nobody chose yet: offered
  assert.equal(creaturesOnly(index.books[1]), true);
  assert.equal(bookContents(index.books[3]), "2 druhy, 1 background");
});
