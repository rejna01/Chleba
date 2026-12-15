import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readViews,
  displayView,
  openDefault,
  pickView,
  renameView,
  deleteView,
  duplicateView,
  changeView,
  restoreVersion,
  saveArranged,
  HISTORY_MAX,
  lookName,
} from "./views.js";
import { resolvePage } from "./pages.js";
import { DEFAULT_LAYOUTS } from "./layouts/index.js";

const DEFAULT = {
  active: "default",
  views: [{ id: "default", name: "PHB 2014", look: "phb2014", base: "phb2014", history: [] }],
};

test("readViews falls back to one PHB 2014 view", () => {
  assert.deepEqual(readViews(undefined), DEFAULT);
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

const NOW = "2026-12-15T18:00:00.000Z";
const view = (id, more = {}) => ({ id, name: id, look: "diary", base: "cards", history: [], ...more });
const P = (id) => [{ id, title: id, type: "sheet", columns: 12, sections: [] }];

test("readViews keeps what it can't read, and unknown keys", () => {
  assert.deepEqual(readViews("{bad"), { ...DEFAULT, unreadable: ["{bad"] });
  const s = readViews(JSON.stringify({ v: 2, active: "a", views: [view("a"), { name: "no id" }] }));
  assert.equal(s.v, 2);
  assert.deepEqual(s.views.map((v) => v.id), ["a"]);
  assert.deepEqual(s.unreadable, [{ name: "no id" }]);
  assert.deepEqual(readViews(JSON.stringify(s)), s); // reading again adds nothing
});

test("changeView pushes the previous version, newest first", () => {
  const s1 = changeView({ active: "a", views: [view("a")] }, "a", { pages: P("one") }, NOW);
  const s2 = changeView(s1, "a", { look: "phb2014" }, NOW);
  assert.equal(s2.views[0].look, "phb2014");
  assert.deepEqual(s2.views[0].history, [
    { savedAt: NOW, look: "diary", base: "cards", pages: P("one") },
    { savedAt: NOW, look: "diary", base: "cards" },
  ]);
  const s3 = changeView(s2, "a", { pages: undefined }, NOW); // reset to default
  assert.equal("pages" in s3.views[0], false);
  assert.deepEqual(s3.views[0].history[0].pages, P("one"));
});

test("a change that changes nothing adds no history", () => {
  const s = { active: "a", views: [view("a", { pages: P("one") })] };
  assert.equal(changeView(s, "a", { pages: P("one"), look: "diary" }, NOW), s);
});

test("history keeps the last 30 versions", () => {
  let s = { active: "a", views: [view("a")] };
  for (let i = 0; i < 35; i++) s = changeView(s, "a", { pages: P("p" + i) }, NOW);
  assert.equal(s.views[0].history.length, HISTORY_MAX);
  assert.deepEqual(s.views[0].history[0].pages, P("p33"));
});

test("restoring a version can itself be undone", () => {
  const s1 = changeView({ active: "a", views: [view("a")] }, "a", { pages: P("one") }, NOW);
  const s2 = restoreVersion(s1, "a", s1.views[0].history[0], NOW);
  assert.equal("pages" in s2.views[0], false);
  assert.deepEqual(s2.views[0].history[0].pages, P("one"));
  assert.equal(s2.views[0].history.length, 2);
});

test("duplicating opens a copy with its own empty history", () => {
  const s = { active: "a", views: [view("a", { pages: P("one"), history: [{ savedAt: NOW }] })] };
  const copy = duplicateView(s, "a");
  assert.deepEqual(copy.views[0], s.views[0]);
  assert.deepEqual(copy.views[1], view("a-2", { name: "a (kopie)", pages: P("one") }));
  assert.equal(copy.active, "a-2");
  const styled = duplicateView(s, "a", { look: "phb2014" });
  assert.equal(styled.views[1].name, "a – PHB 2014");
  assert.equal(styled.views[1].look, "phb2014");
});

test("deleting: the last view stays; deleting the open one opens the first", () => {
  const one = { active: "a", views: [view("a")] };
  assert.equal(deleteView(one, "a"), one);
  const s = deleteView({ active: "b", views: [view("a"), view("b")] }, "b");
  assert.deepEqual([s.active, s.views.length], ["a", 1]);
});

test("pickView and renameView", () => {
  const s = { active: "a", views: [view("a"), view("b")] };
  assert.equal(pickView(s, "b").active, "b");
  assert.equal(pickView(s, "zzz"), s);
  assert.equal(renameView(s, "a", "  Na cesty ").views[0].name, "Na cesty");
  assert.equal(renameView(s, "a", "  "), s);
  assert.equal(renameView(s, "a", "x".repeat(80)).views[0].name.length, 60);
});

test("an arranged view deleted on another device comes back as a view", () => {
  const s = saveArranged({ active: "b", views: [view("b")] }, view("a"), P("one"), NOW);
  assert.deepEqual(s.views[1], view("a", { pages: P("one") }));
  assert.equal(s.active, "a");
});

test("displayView says when a view is not one of ours", () => {
  assert.equal(displayView({ active: "a", views: [view("a")] }).known, true);
  assert.equal(displayView({ active: "a", views: [view("a", { look: "neon" })] }).known, false);
});

test("readViews keeps a views value that isn't a list", () => {
  const s = readViews('{"v":2,"views":"oops"}');
  assert.deepEqual(s, { ...DEFAULT, v: 2, unreadable: ["oops"] });
});

test("a change to a view that doesn't exist changes nothing", () => {
  const s = { active: "a", views: [view("a")] };
  assert.equal(changeView(s, "x", { look: "phb2014" }, NOW), s);
  assert.equal(duplicateView(s, "x"), s);
  assert.equal(deleteView(s, "x"), s);
});

test("readViews keeps a damaged history", () => {
  const raw = JSON.stringify({ active: "a", views: [view("a", { history: "oops" }), view("b", { history: [7, { savedAt: NOW }] })] });
  const s = readViews(raw);
  assert.deepEqual(s.views.map((v) => v.history), [[], [{ savedAt: NOW }]]);
  assert.deepEqual(s.unreadable, [{ view: "a", history: "oops" }, { view: "b", history: [7] }]);
  assert.deepEqual(readViews(JSON.stringify(s)), s);
});

test("two views with the same id both stay and change on their own", () => {
  const raw = JSON.stringify({ active: "a", views: [view("a"), view("a", { pages: P("mine") }), view("a-2")] });
  const s = readViews(raw);
  assert.equal(new Set(s.views.map((v) => v.id)).size, 3);
  assert.equal(s.views[2].id, "a-2"); // an id of its own stays
  const after = changeView(s, "a", { pages: P("new") }, NOW);
  assert.deepEqual(after.views[1], s.views[1]);
  assert.deepEqual(after.views[1].pages, P("mine"));
});

test("a view name that isn't text is replaced and kept aside", () => {
  const raw = JSON.stringify({ active: "a", views: [view("a", { name: { x: 1 } }), view("b", { name: 7 }), { id: "c", look: "diary", base: "cards" }] });
  const s = readViews(raw);
  assert.deepEqual(s.views.map((v) => v.name), ["a", "7", "c"]);
  assert.deepEqual(s.unreadable, [{ view: "a", name: { x: 1 } }]);
  assert.deepEqual(readViews(JSON.stringify(s)), s);
});

test("lookName is always text", () => {
  assert.equal(lookName("diary"), "Deník");
  assert.equal(lookName("neon"), "neon");
  assert.equal(lookName({ x: 1 }), "?");
  assert.equal(lookName("constructor"), "constructor");
});
