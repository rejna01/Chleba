import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanPages,
  defaultSize,
  hiddenSections,
  moveToPage,
  hideSection,
  showSection,
  addPage,
  renamePage,
  movePage,
  deletePage,
  mergePages,
  pagesToStore,
  pageTitle,
} from "./editPages.js";
import { unplacedFields } from "./pages.js";
import { SECTION_KEYS } from "./sections/registry.js";
import { DEFAULT_LAYOUTS } from "./layouts/index.js";

// the three printed pages, without "Automatic"
const phb = () => cleanPages(DEFAULT_LAYOUTS.phb2014.pages.slice(0, 3));
const keys = (pages) => pages.flatMap((p) => (p.sections || []).map((s) => s.key)).sort();
const find = (pages, key) => pages.flatMap((p) => p.sections || []).find((s) => s.key === key);
const bottom = (page) => Math.max(0, ...page.sections.map((s) => s.y + s.h));
const NOTES = { id: "n", type: "notes", text: "x" };

test("cleanPages drops unknown and repeated boxes, places the rest, always has a page", () => {
  const empty = [{ id: "main", title: "Stránka 1", type: "sheet", columns: 12, sections: [] }];
  assert.deepEqual(cleanPages([]), empty);
  assert.deepEqual(cleanPages(null), empty);
  const out = cleanPages([
    { id: "p", type: "sheet", sections: [{ key: "coins", x: 40 }, { key: "zzz" }, { key: "feats" }] },
    NOTES,
    { type: "sheet", sections: [{ key: "coins" }] },
  ]);
  assert.deepEqual(keys(out), ["coins", "feats"]);
  assert.ok(find(out, "coins").x + find(out, "coins").w <= 12);
  assert.equal(out[1], NOTES);
  assert.ok(out[2].id && out[2].id !== "p"); // a page without an id can still be opened
});

test("hidden boxes: covered means its fields are already on the sheet", () => {
  const hidden = hiddenSections(hideSection(phb(), "treasure2014"));
  assert.equal(hidden.find((h) => h.key === "treasure2014").covered, false);
  assert.equal(hidden.find((h) => h.key === "attacksCards").covered, true);
  const titles = hidden.map((h) => h.title);
  assert.ok(titles.every(Boolean));
  assert.equal(new Set(titles).size, titles.length);
});

test("hide and show puts a box into the first free place in its default size", () => {
  const hidden = hideSection(phb(), "treasure2014");
  const back = showSection(hidden, "details", "treasure2014");
  assert.deepEqual(find(back, "treasure2014"), { key: "treasure2014", x: 4, y: 28, ...defaultSize("treasure2014") });
  assert.deepEqual(keys(back), keys(phb()));
  assert.equal(showSection(back, "details", "treasure2014"), back); // never twice
});

test("every section has a default size", () => {
  for (const key of SECTION_KEYS) {
    const { w, h } = defaultSize(key);
    assert.ok(w >= 2 && h >= 2, key);
  }
});

test("moving to another page keeps the size and leaves the first page", () => {
  const before = phb();
  const box = find(before, "equipment");
  const end = bottom(before.find((p) => p.id === "details"));
  const after = moveToPage(before, "equipment", "details");
  assert.deepEqual(find([after.find((p) => p.id === "details")], "equipment"), { ...box, x: 0, y: end }); // no hole is big enough
  assert.deepEqual(keys(after), keys(before));
  assert.equal(moveToPage(after, "equipment", "details"), after);
  assert.equal(moveToPage(after, "equipment", "nope"), after);
});

test("deleting a page hides its boxes; the last sheet page and pages of other types can't be deleted", () => {
  const after = deletePage(phb(), "details");
  assert.deepEqual(after.map((p) => p.id), ["main", "spells"]);
  assert.ok(hiddenSections(after).some((h) => h.key === "treasure2014" && !h.covered));
  const one = cleanPages([{ id: "p", type: "sheet", sections: [] }, NOTES]);
  assert.equal(deletePage(one, "p"), one);
  assert.equal(deletePage(one, "n"), one);
});

test("values of a deleted page's boxes are listed as unplaced", () => {
  assert.deepEqual(unplacedFields({ treasure: "gold" }, phb()), []);
  assert.deepEqual(unplacedFields({ treasure: "gold" }, deletePage(phb(), "details")), ["treasure"]);
});

test("merging keeps every box once, page after page, and other page types", () => {
  const before = cleanPages([...DEFAULT_LAYOUTS.phb2014.pages, NOTES]);
  const after = mergePages(before);
  assert.deepEqual(after.map((p) => p.id), ["main", "n"]);
  assert.deepEqual(keys(after), keys(before));
  assert.ok(find(after, "treasure2014").y >= bottom(before[0]));
  assert.deepEqual(cleanPages(after), after);
  assert.equal(mergePages(after), after);
});

test("added pages get a free id; rename trims and caps at 40, empty changes nothing; movePage stops at the ends", () => {
  const two = addPage(addPage(phb(), "Nová stránka"), "Nová stránka");
  assert.deepEqual(two.slice(3), [
    { id: "page-1", title: "Nová stránka", type: "sheet", columns: 12, sections: [] },
    { id: "page-2", title: "Nová stránka", type: "sheet", columns: 12, sections: [] },
  ]);
  assert.equal(renamePage(two, "page-1", "  Boj ")[3].title, "Boj");
  assert.equal(renamePage(two, "page-1", "x".repeat(50))[3].title.length, 40);
  assert.equal(renamePage(two, "page-1", " "), two);
  assert.deepEqual(movePage(phb(), "spells", -1).map((p) => p.id), ["main", "spells", "details"]);
  const pages = phb();
  assert.equal(movePage(pages, "main", -1), pages);
  assert.equal(movePage(pages, "spells", 1), pages);
});

test("pagesToStore: an unchanged default is stored as no pages", () => {
  for (const base of Object.keys(DEFAULT_LAYOUTS))
    assert.equal(pagesToStore(base, cleanPages(DEFAULT_LAYOUTS[base].pages)), undefined);
  assert.ok(pagesToStore("phb2014", hideSection(phb(), "coins")));
});

test("titles that aren't text can't break the sheet", () => {
  const [a, b, c] = cleanPages([
    { id: "p", title: { x: 1 }, type: "sheet", sections: [{ key: "coins", title: ["x"] }] },
    { id: "q", title: 5, type: "sheet", sections: [{ key: "feats", title: "Moje" }] },
    { id: "n", title: { x: 1 }, type: "notes" },
  ]);
  assert.equal("title" in a, false);
  assert.equal("title" in a.sections[0], false);
  assert.equal(b.title, "5");
  assert.equal(b.sections[0].title, "Moje");
  assert.deepEqual([a, b, c].map(pageTitle), ["p", "5", "n"]);
  assert.equal(pageTitle({ id: {}, title: null, type: "x" }), "?");
});

test("a sheet page sharing its id with another page type gets its own", () => {
  const clash = { id: "p", type: "notes", text: "x" };
  const pages = cleanPages([
    { id: "p", type: "sheet", sections: [{ key: "coins" }] },
    { id: "q", type: "sheet", sections: [{ key: "feats" }] },
    clash,
  ]);
  assert.equal(new Set(pages.map((p) => p.id)).size, 3);
  assert.equal(pages[2], clash);
  assert.deepEqual(deletePage(pages, pages[0].id).map((p) => p.id), ["q", "p"]);
  assert.deepEqual(keys(moveToPage(pages, "feats", pages[0].id)), ["coins", "feats"]);
});

test("a box moved to another page goes into a free place there", () => {
  const pages = cleanPages([
    { id: "a", type: "sheet", sections: [{ key: "coins", x: 2, y: 0, w: 4, h: 3 }] },
    { id: "b", type: "sheet", sections: [{ key: "feats", x: 0, y: 0, w: 4, h: 6 }, { key: "equipment", x: 8, y: 0, w: 4, h: 6 }] },
  ]);
  const place = (list, key) => {
    const { x, y } = list[1].sections.find((s) => s.key === key);
    return { x, y };
  };
  const moved = moveToPage(pages, "coins", "b");
  assert.deepEqual(place(moved, "coins"), { x: 4, y: 0 });
});

test("a box without fields is offered like any other missing one", () => {
  const arranged = [{ id: "main", title: "Main", type: "sheet", columns: 12, sections: [{ key: "header", x: 0, y: 0, w: 12, h: 4 }] }];
  assert.equal(hiddenSections(arranged).find((h) => h.key === "classFeaturesAuto").covered, false);
  assert.deepEqual(cleanPages(arranged), arranged); // an arranged view stays as it is
  assert.equal(hiddenSections(showSection(arranged, "main", "classFeaturesAuto")).some((h) => h.key === "classFeaturesAuto"), false);
});
