import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultBooks, tickedBooks, toggleBook, booksValue, bookContents } from "./books.js";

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
  assert.equal(booksValue(toggleBook(ticked, "WoW")), '["OLD","PHB","WoW"]');
  assert.equal(booksValue(toggleBook(ticked, "PHB")), '["OLD"]');
  assert.deepEqual([...ticked], ["OLD", "PHB"]);
});

test("bookContents uses Czech plurals and leaves out nothing-of-that", () => {
  assert.equal(bookContents({ classes: 12, subclasses: 48, feats: 77 }), "12 tříd, 48 podtříd, 77 featů");
  assert.equal(bookContents({ classes: 1, subclasses: 2, feats: 0 }), "1 třída, 2 podtřídy");
  assert.equal(bookContents({ classes: 4, subclasses: 1, feats: 1 }), "4 třídy, 1 podtřída, 1 feat");
  assert.equal(bookContents({ classes: 0, subclasses: 0, feats: 3 }), "3 featy");
});
