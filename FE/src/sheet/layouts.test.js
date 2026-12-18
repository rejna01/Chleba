import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_LAYOUTS } from "./layouts/index.js";
import { hiddenSections } from "./editPages.js";
import { SECTIONS, SECTION_KEYS, sectionHolds } from "./sections/registry.js";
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

test("Cards has the friend's journal's pages", () => {
  const titles = ["Character", "Combat", "Features", "Inventory", "Notes", "Appearance & Backstory"];
  assert.deepEqual(cards.map((p) => p.title), titles);
  assert.deepEqual(pagesForFields(cards, ["weaponName1", "cantrips1"]), new Set(["combat"]));
  assert.deepEqual(pagesForFields(cards, ["equipment", "gp"]), new Set(["inventory"]));
});

test("PHB 2024: the ability boxes stand in even rows", () => {
  const main = DEFAULT_LAYOUTS.phb2024.pages[0].sections;
  const box = (name) => main.find((s) => s.key === `ability${name}`);
  for (const [a, b] of [["Strength", "Intelligence"], ["Dexterity", "Wisdom"], ["Constitution", "Charisma"]]) {
    assert.equal(box(a).y, box(b).y, a);
    assert.equal(box(a).h, box(b).h, a);
  }
  assert.equal(new Set(main.filter((s) => s.key.startsWith("ability")).map((s) => s.h)).size, 1);
});

test("Cards places every known field exactly once", () => {
  const ids = cards.flatMap((p) => p.sections).flatMap((s) => SECTIONS[s.key].fields);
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

test("every look's header has class and level as two fields", () => {
  for (const key of ["header", "header2014", "headerCards"]) {
    const { fields, props } = SECTIONS[key];
    assert.equal(fields.includes("level"), true, key);
    assert.equal(props.labels.classAndLevel, "Class", key);
  }
});

test("every look shows the features by level once", () => {
  for (const [name, layout] of Object.entries(DEFAULT_LAYOUTS)) {
    const on = layout.pages.filter((p) => p.sections.some((s) => s.key === "classFeaturesAuto")).map((p) => p.title);
    assert.deepEqual(on, [name === "cards" ? "Features" : "Automatic"], name);
  }
});

test("every look shows the feats list once, beside the features by level", () => {
  for (const [name, layout] of Object.entries(DEFAULT_LAYOUTS)) {
    const on = layout.pages.filter((p) => p.sections.some((s) => s.key === "featsAuto"));
    assert.deepEqual(on.map((p) => p.title), [name === "cards" ? "Features" : "Automatic"], name);
  }
});

test("every look shows the resources once", () => {
  for (const [name, layout] of Object.entries(DEFAULT_LAYOUTS)) {
    const on = layout.pages.filter((p) => p.sections.some((s) => s.key === "resourcesAuto"));
    assert.deepEqual(on.map((p) => p.title), [name === "cards" ? "Combat" : "Automatic"], name);
  }
});

test("every look shows the companions once", () => {
  for (const [name, layout] of Object.entries(DEFAULT_LAYOUTS)) {
    const on = layout.pages.flatMap((p) => p.sections.filter((s) => s.key === "companionsAuto").map(({ x, y, w, h }) => [p.title, x, y, w, h]));
    assert.deepEqual(on, [name === "cards" ? ["Combat", 0, 20, 12, 14] : ["Automatic", 0, 32, 12, 16]], name);
  }
  const combat = DEFAULT_LAYOUTS.cards.pages.find((p) => p.title === "Combat");
  assert.equal(combat.sections.find((s) => s.key === "spells").y, 34);
});

test("Conditions and Concentration have their place in every view", () => {
  for (const [name, layout] of Object.entries(DEFAULT_LAYOUTS)) {
    const at = (key) => layout.pages.flatMap((p) => p.sections.filter((s) => s.key === key).map(({ x, y, w, h }) => [p.title, x, y, w, h]));
    const [page, y] = name === "cards" ? ["Character", 13] : ["Automatic", 0];
    assert.deepEqual(at("conditionsAuto"), [[page, 0, y, 6, 4]], name);
    assert.deepEqual(at("concentrationAuto"), [[page, 6, y, 6, 4]], name);
    assert.deepEqual(pagesForFields(layout.pages, ["_exh"]), new Set([layout.pages.find((p) => p.title === page).id]));
    assert.deepEqual(unplacedFields({ _conditions: "[]", _conc: "x", _hpMaxMod: "5", _cheatSheet: "{}" }, layout.pages), []);
  }
});

test("the box of emanations is there to be added and in no default layout", () => {
  for (const [name, layout] of Object.entries(DEFAULT_LAYOUTS)) {
    assert.ok(!layout.pages.some((p) => p.sections.some((s) => s.key === "emanationsAuto")), name);
    assert.ok(hiddenSections(layout.pages).some((s) => (s.key ?? s) === "emanationsAuto"), name);
  }
  assert.ok(sectionHolds(SECTIONS.emanationsAuto, "_auras"));
});
