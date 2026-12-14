import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_LAYOUTS } from "./layouts/index.js";
import { SECTIONS, SECTION_KEYS } from "./sections/registry.js";
import { validatePages } from "./pages.js";
import { FIELDS } from "./catalogue.js";

const layout = DEFAULT_LAYOUTS.phb2024;

test("the PHB 2024 layout is valid as shipped", () => {
  const { pages } = validatePages(layout.pages, SECTION_KEYS);
  assert.deepEqual(pages, layout.pages);
});

test("every field a section names is in the catalogue", () => {
  for (const [key, s] of Object.entries(SECTIONS))
    for (const id of s.fields) assert.ok(FIELDS.has(id), `${key}: ${id}`);
});

test("name and portrait are placed", () => {
  const placed = new Set(layout.pages.flatMap((p) => p.sections.flatMap((s) => SECTIONS[s.key].fields)));
  assert.ok(placed.has("characterName"));
  assert.ok(placed.has("appearance"));
});

test("sections on a page don't overlap and fit 12 columns", () => {
  for (const page of layout.pages) {
    const r = page.sections;
    for (const s of r) assert.ok(s.x >= 0 && s.w > 0 && s.x + s.w <= 12, `${page.id}/${s.key}`);
    for (let i = 0; i < r.length; i++)
      for (let j = i + 1; j < r.length; j++) {
        const a = r[i];
        const b = r[j];
        const hit = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        assert.ok(!hit, `${page.id}: ${a.key} overlaps ${b.key}`);
      }
  }
});

import { SECTION_TYPES } from "./sections/types.js";

test("every section's type has a component", () => {
  for (const [key, s] of Object.entries(SECTIONS)) assert.ok(SECTION_TYPES.includes(s.type), `${key}: ${s.type}`);
});
