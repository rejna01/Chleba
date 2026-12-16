import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePages, readingOrder, resolvePage, pagesForFields, lastFieldPage } from "./pages.js";
import { DEFAULT_LAYOUTS } from "./layouts/index.js";

test("validatePages drops unknown and duplicate sections, keeps other page types, lists hidden", () => {
  const notes = { id: "n", type: "notes", whatever: 1 };
  const { pages, hidden } = validatePages(
    [{ id: "p", type: "sheet", sections: [{ key: "feats" }, { key: "zzz" }, { key: "feats" }] }, notes],
    new Set(["feats", "coins"]),
  );
  assert.deepEqual(pages[0].sections, [{ key: "feats" }]);
  assert.deepEqual(pages[1], notes);
  assert.deepEqual(hidden, ["coins"]);
});

test("validatePages survives junk", () => {
  assert.deepEqual(validatePages(null, new Set(["a"])), { pages: [], hidden: ["a"] });
  const { pages } = validatePages([{ id: "p", type: "sheet" }], new Set());
  assert.deepEqual(pages[0].sections, []);
});

test("readingOrder: top to bottom, then left to right", () => {
  const out = readingOrder([
    { key: "b", x: 6, y: 0 },
    { key: "c", x: 0, y: 4 },
    { key: "a", x: 0, y: 0 },
  ]);
  assert.deepEqual(out.map((s) => s.key), ["a", "b", "c"]);
});

test("resolvePage", () => {
  const pages = [{ id: "a" }, { id: "b" }];
  assert.equal(resolvePage(pages, "b").id, "b");
  assert.equal(resolvePage(pages, "zzz").id, "a");
  assert.equal(resolvePage(pages, null).id, "a");
});

test("pagesForFields finds the pages holding changed fields", () => {
  const pages = DEFAULT_LAYOUTS.phb2024.pages;
  assert.deepEqual(pagesForFields(pages, ["currentHitPoints"]), new Set(["main"]));
  assert.deepEqual(pagesForFields(pages, ["spellLevel1Spells1"]), new Set(["spells"]));
  assert.deepEqual(pagesForFields(pages, ["weaponName9"]), new Set(["main"]));
  assert.deepEqual(pagesForFields(pages, ["nope"]), new Set());
});

import { unplacedFields } from "./pages.js";

test("unplacedFields lists filled fields no placed section shows", () => {
  const pages = [{ id: "p", type: "sheet", sections: [{ key: "feats" }] }];
  const values = { feats: "Alert", treasure: "gold", ideals: "", _layout: "{}", _inventory: "[]", nope: "x", weaponName9: "Axe" };
  assert.deepEqual(unplacedFields(values, pages), ["treasure", "weaponName9"]);
});

test("other fields go to the last page with ordinary boxes", () => {
  const page = (id, key) => ({ id, type: "sheet", sections: key ? [{ key }] : [] });
  const pages = [page("a", "header"), page("b", "feats"), page("auto", "classFeaturesAuto"), { id: "x", type: "notes" }];
  assert.equal(lastFieldPage(pages).id, "b");
  assert.equal(lastFieldPage([page("only", "classFeaturesAuto")]).id, "only");
  assert.equal(lastFieldPage([{ id: "x", type: "notes" }]), undefined);
});
