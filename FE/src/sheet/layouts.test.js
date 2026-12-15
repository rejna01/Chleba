import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_LAYOUTS } from "./layouts/index.js";
import { SECTIONS, SECTION_KEYS } from "./sections/registry.js";
import { validatePages, unplacedFields, pagesForFields } from "./pages.js";
import { FIELDS } from "./catalogue.js";
import { SECTION_TYPES } from "./sections/types.js";
import sheet from "../../../BE_dnd/layouts/characterSheet.json" with { type: "json" };

for (const [name, layout] of Object.entries(DEFAULT_LAYOUTS)) {
  test(`the ${name} layout is valid as shipped`, () => {
    const { pages } = validatePages(layout.pages, SECTION_KEYS);
    assert.deepEqual(pages, layout.pages);
  });

  test(`${name}: name and portrait are placed`, () => {
    const placed = new Set(layout.pages.flatMap((p) => p.sections.flatMap((s) => SECTIONS[s.key].fields)));
    assert.ok(placed.has("characterName"));
    assert.ok(placed.has("appearance"));
  });

  test(`${name}: sections on a page don't overlap and fit 12 columns`, () => {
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
}

test("every field a section names is in the catalogue", () => {
  for (const [key, s] of Object.entries(SECTIONS))
    for (const id of s.fields) assert.ok(FIELDS.has(id), `${key}: ${id}`);
});

test("every section's type has a component", () => {
  for (const [key, s] of Object.entries(SECTIONS)) assert.ok(SECTION_TYPES.includes(s.type), `${key}: ${s.type}`);
});

const p14 = DEFAULT_LAYOUTS.phb2014?.pages;

test("PHB 2014 places every field of the old sheet", () => {
  const all = Object.fromEntries(sheet.fields.map((f) => [f.id, f.type === "checkbox" ? "1.0" : "x"]));
  assert.deepEqual(unplacedFields(all, p14), []);
});

test("2024-only fields show up as unplaced on a 2014 view", () => {
  assert.deepEqual(
    unplacedFields({ feats: "Alert", weaponNotes2: "x", cantrips1Range: "60 ft", strength: "10" }, p14),
    ["cantrips1Range", "feats", "weaponNotes2"],
  );
});

test("spell rows past the fixed count belong to the Spells page", () => {
  assert.deepEqual(pagesForFields(p14, ["spellLevel1Spells13"]), new Set(["spells"]));
  assert.deepEqual(pagesForFields(p14, ["cantrips9"]), new Set(["spells"]));
  assert.deepEqual(pagesForFields(p14, ["treasure"]), new Set(["details"]));
});

const cards = DEFAULT_LAYOUTS.cards?.pages;

test("Cards is one page", () => assert.equal(cards?.length, 1));

test("Cards places every known field exactly once", () => {
  const ids = cards[0].sections.flatMap((s) => SECTIONS[s.key].fields);
  assert.deepEqual([...ids].sort(), [...FIELDS.keys()].sort());
});

test("Cards also holds list rows past the fixed ones", () => {
  const extra = {
    weaponName9: "x",
    weaponNotes9: "x",
    cantrips9: "x",
    spellLevel1Spells20: "x",
    spellLevel1Spells20Range: "x",
  };
  assert.deepEqual(unplacedFields(extra, cards), []);
});
