import { test } from "node:test";
import assert from "node:assert/strict";
import { readViews, displayView } from "./views.js";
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

test("displayView shows not-yet-built looks and bases as PHB 2024", () => {
  const raw = JSON.stringify({ active: "a", views: [{ id: "a", name: "A", look: "diary", base: "cards" }] });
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
