import { test } from "node:test";
import assert from "node:assert/strict";
import { placeSection, stepSection, tidySections, trackAt, COLUMNS, MIN_H, MIN_W } from "./arrange.js";
import { DEFAULT_LAYOUTS } from "./layouts/index.js";

const A = { key: "A", x: 0, y: 0, w: 4, h: 3 };
const B = { key: "B", x: 0, y: 3, w: 4, h: 3 };
const C = { key: "C", x: 4, y: 0, w: 8, h: 6 };
const at = (list) => Object.fromEntries(list.map((s) => [s.key, [s.x, s.y, s.w, s.h]]));

// inside the grid, nothing over anything else, no row without a box
function assertTidy(list, message) {
  const rows = new Set();
  for (const a of list) {
    assert.ok([a.x, a.y, a.w, a.h].every(Number.isInteger), `${message}: whole numbers`);
    assert.ok(a.x >= 0 && a.y >= 0 && a.w >= MIN_W && a.h >= MIN_H && a.x + a.w <= COLUMNS, `${message}: ${a.key} inside`);
    for (let r = a.y; r < a.y + a.h; r++) rows.add(r);
    for (const b of list)
      if (a !== b)
        assert.ok(
          a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y,
          `${message}: ${a.key} over ${b.key}`,
        );
  }
  assert.equal(rows.size, Math.max(0, ...list.map((s) => s.y + s.h)), `${message}: empty row`);
}

test("moving a box down swaps it with the one below", () => {
  assert.deepEqual(at(placeSection([A, B, C], "A", { y: 3 })), { A: [0, 3, 4, 3], B: [0, 0, 4, 3], C: [4, 0, 8, 6] });
});

test("moving a box up pushes the other down", () => {
  assert.deepEqual(at(placeSection([A, B, C], "B", { y: 0 })), { A: [0, 3, 4, 3], B: [0, 0, 4, 3], C: [4, 0, 8, 6] });
});

test("a wider box pushes its neighbour down, others stay", () => {
  assert.deepEqual(at(placeSection([A, B, C], "A", { w: 6 })), { A: [0, 0, 6, 3], B: [0, 3, 4, 3], C: [4, 3, 8, 6] });
});

test("a taller box pushes the one below", () => {
  assert.deepEqual(at(placeSection([A, B, C], "A", { h: 5 })), { A: [0, 0, 4, 5], B: [0, 5, 4, 3], C: [4, 0, 8, 6] });
});

test("a box stays inside the grid and above the smallest size", () => {
  assert.deepEqual(at(placeSection([A], "A", { x: 11, y: -4 })).A, [8, 0, 4, 3]);
  assert.deepEqual(at(placeSection([A], "A", { w: 1, h: 0 })).A, [0, 0, 2, 2]);
  assert.deepEqual(at(placeSection([C], "C", { w: 20 })).C, [4, 0, 8, 6]); // wider than what is left of the page
});

test("titles stay, the input isn't changed, an unknown box changes nothing", () => {
  const list = [{ ...A, title: "Moje" }, B];
  const before = structuredClone(list);
  assert.equal(placeSection(list, "A", { y: 3 })[0].title, "Moje");
  assert.deepEqual(list, before);
  assert.equal(placeSection(list, "zzz", { y: 3 }), list);
});

test("tidySections repairs silly positions and leaves the defaults alone", () => {
  const out = tidySections([
    { key: "A", x: 40, y: 0, w: 4, h: 3 },
    { key: "B" },
    { key: "C", x: "a", y: 9, w: 99, h: 2 },
    { key: "D", x: 1, y: 1e9, w: 2, h: 1e9 },
    { key: "E", x: 0.5, y: null, w: -3, h: NaN },
  ]);
  assert.deepEqual(out.map((s) => s.key), ["A", "B", "C", "D", "E"]);
  assertTidy(out, "repaired");
  for (const l of Object.values(DEFAULT_LAYOUTS))
    for (const p of l.pages) assert.deepEqual(tidySections(p.sections), p.sections);
});

test("moving or resizing any box in any default never overlaps or loses one", () => {
  for (const l of Object.values(DEFAULT_LAYOUTS))
    for (const p of l.pages) {
      const end = Math.max(...p.sections.map((s) => s.y + s.h));
      for (const s of p.sections)
        for (const rect of [
          ...[0, 6].flatMap((x) => [0, Math.floor(end / 2), end].map((y) => ({ x, y }))),
          { w: 12 },
          { w: 2, h: 2 },
          { h: s.h + 7 },
        ]) {
          const out = placeSection(p.sections, s.key, rect);
          const name = `${l.id}/${p.id}/${s.key} ${JSON.stringify(rect)}`;
          assert.deepEqual(out.map((o) => o.key), p.sections.map((o) => o.key), name);
          assertTidy(out, name);
          assert.deepEqual(tidySections(out), out, name); // a reload draws the same
        }
    }
});

test("trackAt finds the column or row under the pointer, also below the last row", () => {
  const t = [100, 100, 100];
  assert.deepEqual([-5, 0, 105, 106, 400].map((px) => trackAt(t, 6, px)), [0, 0, 0, 1, 5]);
});

test("a keyboard step always does something, or nothing at the edge", () => {
  assert.deepEqual(at(stepSection([A, B], "A", 0, 1)), { A: [0, 3, 4, 3], B: [0, 0, 4, 3] });
  assert.deepEqual(at(stepSection([A, B], "B", 0, -1)), { A: [0, 3, 4, 3], B: [0, 0, 4, 3] });
  assert.deepEqual(at(stepSection([A], "A", 1, 0)), { A: [1, 0, 4, 3] });
  const list = [A, B];
  assert.equal(stepSection(list, "B", 0, 1), list);
  assert.equal(stepSection(list, "A", 0, -1), list);
  assert.equal(stepSection(list, "A", -1, 0), list);
});
