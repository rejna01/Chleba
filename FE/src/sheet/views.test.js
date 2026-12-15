import { test } from "node:test";
import assert from "node:assert/strict";
import { readViews, displayView, openDefault } from "./views.js";
import { resolvePage } from "./pages.js";
import { DEFAULT_LAYOUTS } from "./layouts/index.js";

const DEFAULT = {
  active: "default",
  views: [{ id: "default", name: "PHB 2014", look: "phb2014", base: "phb2014", history: [] }],
};

test("readViews falls back to one PHB 2014 view", () => {
  assert.deepEqual(readViews(undefined), DEFAULT);
  assert.deepEqual(readViews("{bad"), DEFAULT);
  assert.deepEqual(readViews('{"views":[]}'), DEFAULT);
  assert.deepEqual(readViews("null"), DEFAULT);
});

test("readViews: an unknown active view means the first one", () => {
  const s = readViews('{"active":"x","views":[{"id":"a","name":"A","look":"diary","base":"cards"}]}');
  assert.equal(s.active, "a");
  assert.deepEqual(s.views[0].history, []);
});

test("a character without a saved view gets PHB 2014", () => {
  const v = displayView(readViews(undefined));
  assert.equal(v.look, "phb2014");
  assert.deepEqual(v.pages, DEFAULT_LAYOUTS.phb2014.pages);
});

test("a saved PHB 2024 view stays PHB 2024", () => {
  const raw = JSON.stringify({ active: "a", views: [{ id: "a", name: "A", look: "phb2024", base: "phb2024" }] });
  const v = displayView(readViews(raw));
  assert.equal(v.look, "phb2024");
  assert.deepEqual(v.pages, DEFAULT_LAYOUTS.phb2024.pages);
});

test("displayView shows unknown looks and bases as PHB 2024", () => {
  const raw = JSON.stringify({ active: "a", views: [{ id: "a", name: "A", look: "neon", base: "grid" }] });
  const v = displayView(readViews(raw));
  assert.equal(v.look, "phb2024");
  assert.deepEqual(v.pages, DEFAULT_LAYOUTS.phb2024.pages);
});

test("displayView uses a built view's own pages", () => {
  const pages = [{ id: "one", title: "All", type: "sheet", columns: 12, sections: [] }];
  const raw = JSON.stringify({
    active: "a",
    views: [{ id: "a", name: "A", look: "phb2024", base: "phb2024", pages }],
  });
  assert.deepEqual(displayView(readViews(raw)).pages, pages);
});

test("choosing Diary adds a view and keeps the first one", () => {
  const before = readViews(undefined);
  const s = openDefault(before, "cards");
  assert.equal(s.active, "cards");
  assert.deepEqual(s.views, [
    ...DEFAULT.views,
    { id: "cards", name: "Diary", look: "diary", base: "cards", history: [] },
  ]);
  assert.deepEqual(before, DEFAULT); // input untouched
  assert.equal(displayView(s).look, "diary");
  assert.deepEqual(displayView(s).pages, DEFAULT_LAYOUTS.cards.pages);
});

test("going back and forth adds no duplicates", () => {
  let s = readViews(undefined);
  for (const b of ["cards", "phb2014", "cards", "phb2014"]) s = openDefault(s, b);
  assert.equal(s.active, "default");
  assert.equal(s.views.length, 2);
});

test("an arranged view is kept; the plain default opens beside it", () => {
  const mine = { id: "cards", name: "Moje", look: "diary", base: "cards", pages: [], history: [] };
  const s = openDefault({ active: "cards", views: [mine] }, "cards");
  assert.deepEqual(s.views[0], mine);
  assert.equal(s.active, "cards-2");
  assert.equal(s.views[1].pages, undefined);
});

test("a page id the new view doesn't have means its first page", () => {
  assert.equal(resolvePage(DEFAULT_LAYOUTS.cards.pages, "spells").id, "main");
});
