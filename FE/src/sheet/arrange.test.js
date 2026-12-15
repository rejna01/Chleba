import { test } from "node:test";
import assert from "node:assert/strict";
import {
  placeSection,
  stepSection,
  tidySections,
  trackAt,
  dropPlace,
  freeSpot,
  growSections,
  COLUMNS,
  MIN_H,
  MIN_W,
} from "./arrange.js";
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

test("trackAt finds the column or row under the pointer", () => {
  assert.deepEqual([-5, 0, 105, 106, 530].map((px) => trackAt(100, 6, px)), [0, 0, 0, 1, 5]);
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

// three boxes side by side, one under the first
const L = { key: "L", x: 0, y: 0, w: 4, h: 3 };
const M = { key: "M", x: 4, y: 0, w: 4, h: 3 };
const R = { key: "R", x: 8, y: 0, w: 4, h: 3 };
const U = { key: "U", x: 0, y: 3, w: 4, h: 3 };
const drop = (list, key, rect, pointer) => at(placeSection(list, key, dropPlace(list, key, rect, pointer)));

test("a box dropped on its neighbour swaps with it instead of pushing it to a new row", () => {
  const swapped = { L: [4, 0, 4, 3], M: [0, 0, 4, 3], R: [8, 0, 4, 3], U: [0, 3, 4, 3] };
  assert.deepEqual(drop([L, M, R, U], "L", { x: 4, y: 0 }, { x: 5, y: 0 }), swapped);
  assert.deepEqual(drop([L, M, R, U], "L", { x: 3, y: 1 }, { x: 4, y: 1 }), swapped); // not exactly aimed
  assert.deepEqual(drop([L, M, R, U], "M", { x: 0, y: 0 }, { x: 1, y: 0 }), swapped);
});

test("neighbours of different sizes swap too, what is below makes room", () => {
  const wide = { key: "W", x: 4, y: 0, w: 8, h: 5 };
  assert.deepEqual(drop([L, wide, U], "L", { x: 6, y: 1 }, { x: 7, y: 1 }), { L: [8, 0, 4, 3], W: [0, 0, 8, 5], U: [0, 5, 4, 3] });
});

test("a widened box moves its neighbour aside while there is room", () => {
  assert.deepEqual(at(placeSection([L, M], "L", { w: 6 })), { L: [0, 0, 6, 3], M: [6, 0, 4, 3] });
});

test("a box dropped in free space fits into it and moves nothing", () => {
  const tall = { key: "T", x: 8, y: 0, w: 4, h: 9 };
  const low = { key: "B", x: 0, y: 3, w: 8, h: 6 };
  const box = { key: "X", x: 0, y: 9, w: 4, h: 3 };
  // free: columns 4-7, rows 0-2; aimed one row and one column off
  const out = drop([L, tall, low, box], "X", { x: 5, y: 1 }, { x: 6, y: 1 });
  assert.deepEqual(out, { L: [0, 0, 4, 3], T: [8, 0, 4, 9], B: [0, 3, 8, 6], X: [4, 0, 4, 3] });
});

test("free space that is too low: only what is below moves down", () => {
  const tall = { key: "T", x: 4, y: 0, w: 8, h: 9 };
  const low = { key: "B", x: 0, y: 2, w: 4, h: 7 };
  const box = { key: "X", x: 0, y: 9, w: 4, h: 3 };
  const out = drop([tall, low, box], "X", { x: 1, y: 0 }, { x: 1, y: 0 });
  assert.deepEqual(out, { T: [4, 0, 8, 9], X: [0, 0, 4, 3], B: [0, 3, 4, 7] });
});

test("a box dropped on a taller one below it changes places with it", () => {
  const low = { key: "B", x: 0, y: 3, w: 4, h: 10 };
  assert.deepEqual(drop([L, low], "L", { x: 0, y: 4 }, { x: 1, y: 4 }), { L: [0, 10, 4, 3], B: [0, 0, 4, 10] });
});

test("a box pushed away takes the place that got free when there is none below", () => {
  const list = [L, M, R, U, { key: "V", x: 4, y: 3, w: 4, h: 3 }, { key: "Z", x: 8, y: 3, w: 4, h: 3 }];
  const out = drop(list, "Z", { x: 0, y: 0 }, { x: 1, y: 0 });
  assert.deepEqual(out, { ...at(list), Z: [0, 0, 4, 3], L: [8, 3, 4, 3] });
});

test("freeSpot finds the first hole that is big enough, else the bottom", () => {
  assert.deepEqual(freeSpot([L, R, U], { w: 4, h: 3 }), { x: 4, y: 0 });
  assert.deepEqual(freeSpot([L, M, R, U], { w: 8, h: 2 }), { x: 4, y: 3 });
  assert.deepEqual(freeSpot([L, M, R], { w: 2, h: 2 }), { x: 0, y: 3 });
  assert.deepEqual(freeSpot([], { w: 12, h: 2 }), { x: 0, y: 0 });
});

test("growSections gives boxes the rows their contents need and keeps neighbours in line", () => {
  const side = { key: "S", x: 4, y: 0, w: 8, h: 6 };
  const list = [L, U, side];
  assert.equal(growSections(list, { L: 2, U: 3 }), list);
  assert.deepEqual(at(growSections(list, { L: 5 })), { L: [0, 0, 4, 5], U: [0, 5, 4, 3], S: [4, 0, 8, 8] });
});

test("dropping any box anywhere in any default never overlaps or loses one", () => {
  for (const l of Object.values(DEFAULT_LAYOUTS))
    for (const p of l.pages) {
      const end = Math.max(...p.sections.map((s) => s.y + s.h));
      for (const s of p.sections)
        for (let x = 0; x < COLUMNS; x += 3)
          for (let y = 0; y <= end; y += 2) {
            const place = dropPlace(p.sections, s.key, { x: Math.min(x, COLUMNS - s.w), y }, { x, y });
            const out = placeSection(p.sections, s.key, place);
            const name = `${l.id}/${p.id}/${s.key} ${x},${y}`;
            assert.deepEqual(out.map((o) => o.key), p.sections.map((o) => o.key), name);
            assertTidy(out, name);
          }
    }
});

test("a box dropped further along its row moves the boxes between over, nothing gets a new row", () => {
  const row = [
    { key: "P", x: 0, y: 0, w: 2, h: 4 },
    { key: "S", x: 2, y: 0, w: 2, h: 4 },
    { key: "V", x: 4, y: 0, w: 3, h: 4 },
    { key: "Z", x: 7, y: 0, w: 2, h: 4 },
    { key: "T", x: 0, y: 4, w: 12, h: 3 },
  ];
  const right = drop(row, "P", { x: 4, y: 0 }, { x: 4, y: 0 });
  assert.deepEqual(right, { P: [5, 0, 2, 4], S: [0, 0, 2, 4], V: [2, 0, 3, 4], Z: [7, 0, 2, 4], T: [0, 4, 12, 3] });
  const back = placeSection(row, "P", dropPlace(row, "P", { x: 4, y: 0 }, { x: 4, y: 0 }));
  assert.deepEqual(drop(back, "P", { x: 0, y: 0 }, { x: 0, y: 0 }), at(row));
});

test("in every default, swapping along a row of equally high boxes adds no row", () => {
  for (const l of Object.values(DEFAULT_LAYOUTS))
    for (const p of l.pages)
      for (const a of p.sections)
        for (const b of p.sections.filter((o) => o !== a && o.y === a.y && o.h === a.h)) {
          const between = p.sections.filter(
            (o) => o.x >= Math.min(a.x, b.x) && o.x < Math.max(a.x, b.x) && o.y < a.y + a.h && a.y < o.y + o.h,
          );
          if (between.some((o) => o.y !== a.y || o.h !== a.h)) continue;
          const out = placeSection(p.sections, a.key, dropPlace(p.sections, a.key, { x: Math.min(b.x, COLUMNS - a.w), y: b.y }, b));
          const name = `${l.id}/${p.id}: ${a.key} on ${b.key}`;
          assert.deepEqual(out.map((s) => s.y), p.sections.map((s) => s.y), name);
          assertTidy(out, name);
        }
});
