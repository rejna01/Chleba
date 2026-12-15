// Moving and resizing boxes on one page's 12-column grid. Pure; a box is { key, x, y, w, h, … }.
import { readingOrder } from "./pages.js";

export const COLUMNS = 12;
export const MIN_W = 2;
export const MIN_H = 2;
const MAX_H = 200;

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function fit(s) {
  const w = clamp(s.w, MIN_W, COLUMNS);
  return { ...s, x: clamp(s.x, 0, COLUMNS - w), y: Math.max(0, s.y), w, h: clamp(s.h, MIN_H, MAX_H) };
}

function firstFreeBelow(s, placed) {
  let y = s.y;
  for (let hit; (hit = placed.find((p) => overlap(p, { ...s, y }))); ) y = hit.y + hit.h;
  return { ...s, y };
}

function dropEmptyRows(sections) {
  const moved = new Map();
  let end = 0;
  let shift = 0;
  for (const s of [...sections].sort((a, b) => a.y - b.y)) {
    shift += Math.max(0, s.y - end);
    end = Math.max(end, s.y + s.h);
    moved.set(s.key, s.y - shift);
  }
  return sections.map((s) => ({ ...s, y: moved.get(s.key) }));
}

const inOrderOf = (sections, placed) => sections.map((s) => placed.find((p) => p.key === s.key));

const sideBySide = (a, b) => a.y < b.y + b.h && b.y < a.y + a.h;
const isFree = (s, others) => !others.some((o) => overlap(o, s));

// Where a box goes when `moved` takes its place (`old` is where the moved box was):
// beside it, above it, below it, or into the place that got free. Otherwise undefined.
function makeRoom(s, moved, old, placed, others) {
  const rest = [...placed, ...others.filter((o) => o.key !== s.key && !placed.some((p) => p.key === o.key))];
  if (sideBySide(old, s)) {
    const inRow = rest.filter((o) => placed.includes(o) || o.y <= s.y); // lower ones can still go down
    for (let d = 1; d < COLUMNS; d++)
      for (const x of [s.x - d, s.x + d])
        if (x >= 0 && x + s.w <= COLUMNS && isFree({ ...s, x }, inRow)) return { ...s, x };
  }
  const above = { ...s, y: moved.y - s.h };
  if (moved.y > old.y && above.y >= 0 && isFree(above, rest)) return above;
  const below = { ...s, y: moved.y + moved.h };
  if (isFree(below, rest)) return below;
  const left = { ...s, x: old.x, y: old.y };
  return s.w <= old.w && s.h <= old.h && isFree(left, rest) ? left : undefined;
}

// A box moved along its row: the boxes it passed move over into the place that got free.
// Undefined when that doesn't make enough room.
function closeUp(others, moved, old) {
  const right = moved.x > old.x;
  const passed = (s) =>
    sideBySide(old, s) && (right ? s.x > old.x && s.x < moved.x + moved.w : s.x < old.x && s.x + s.w > moved.x);
  const shifted = others.map((s) => (passed(s) ? { ...s, x: s.x + (right ? -old.w : old.w) } : s));
  const fits = shifted.every(
    (s, i) =>
      s === others[i] ||
      (s.x >= 0 && s.x + s.w <= COLUMNS && isFree(s, [moved, ...shifted.filter((o) => o !== s && o.y <= s.y)])),
  );
  return fits ? shifted : undefined;
}

// Puts one box somewhere else or gives it another size; the others make room.
export function placeSection(sections, key, rect) {
  const old = sections.find((s) => s.key === key);
  if (!old) return sections;
  // resizing stops at the page's edge instead of shifting the box
  const wanted = { ...old, ...rect };
  if (rect.x === undefined) wanted.w = Math.min(wanted.w, COLUMNS - old.x);
  const moved = fit(wanted);
  let others = sections.filter((s) => s.key !== key);
  const along = rect.x !== undefined && moved.x !== old.x && sideBySide(old, moved);
  if (along && !isFree(moved, others)) others = closeUp(others, moved, old) || others;
  const placed = [moved];
  for (const s of readingOrder(others))
    placed.push((overlap(s, moved) && makeRoom(s, moved, old, placed, others)) || firstFreeBelow(s, placed));
  return dropEmptyRows(inOrderOf(sections, placed));
}

// Where a dragged box should land. `rect`: the cell its corner is over, `pointer`: the cell
// under the pointer. Free space under the pointer is used as it is; on another box it takes that
// box's place. So the player doesn't have to aim at an exact row or column.
export function dropPlace(sections, key, rect, pointer) {
  const old = sections.find((s) => s.key === key);
  if (!old) return rect;
  const box = fit({ ...old, ...rect });
  const others = sections.filter((s) => s.key !== key);
  const over = others.find((o) => overlap(o, { ...pointer, w: 1, h: 1 }));
  if (!over) {
    const free = nearestFree(box, others, pointer) || nearestFree(box, others.filter((o) => o.y <= pointer.y), pointer);
    return free || { x: box.x, y: box.y };
  }
  if (sideBySide(old, over)) return { x: over.x > old.x ? over.x + over.w - old.w : over.x, y: over.y };
  const right = over.x + over.w - old.w;
  const x = Math.abs(box.x - over.x) <= 1 ? over.x : Math.abs(box.x - right) <= 1 && right >= 0 ? right : box.x;
  const under = over.y >= old.y + old.h && over.x < old.x + old.w && old.x < over.x + over.w;
  return { x, y: under ? Math.max(over.y, over.y + over.h - old.h) : over.y };
}

// The free place nearest to `box` that still holds the pointer; edges of other boxes attract it.
function nearestFree(box, others, pointer) {
  const rows = new Set([0, ...others.flatMap((o) => [o.y, o.y + o.h])]);
  const columns = new Set([0, COLUMNS - box.w, ...others.flatMap((o) => [o.x + o.w, o.x - box.w])]);
  let best;
  for (let y = Math.max(0, pointer.y - box.h + 1); y <= pointer.y; y++)
    for (let x = Math.max(0, pointer.x - box.w + 1); x <= Math.min(pointer.x, COLUMNS - box.w); x++) {
      if (!isFree({ ...box, x, y }, others)) continue;
      const cost =
        Math.abs(y - box.y) + 2 * Math.abs(x - box.x) - (rows.has(y) ? 2.5 : 0) - (columns.has(x) ? 2.5 : 0);
      if (!best || cost < best.cost) best = { x, y, cost };
    }
  return best && { x: best.x, y: best.y };
}

// The first hole, from the top, where a box of this size fits; otherwise below everything.
export function freeSpot(sections, { w, h }) {
  const end = Math.max(0, ...sections.map((s) => s.y + s.h));
  for (let y = 0; y < end; y++)
    for (let x = 0; x + w <= COLUMNS; x++)
      if (y + h <= end && isFree({ x, y, w, h }, sections)) return { x, y };
  return { x: 0, y: end };
}

// Gives every box at least the rows its contents need ({ key: rows }). Whole rows move, so boxes
// that were in line stay in line. Nothing to do: returns the same list.
export function growSections(sections, need) {
  const end = Math.max(0, ...sections.map((s) => s.y + s.h));
  const line = [0]; // where each old row line is now
  for (let n = 1; n <= end; n++)
    line[n] = Math.max(
      line[n - 1] + 1,
      ...sections.filter((s) => s.y + s.h === n).map((s) => line[s.y] + Math.min(need[s.key] || 0, MAX_H)),
    );
  if (line[end] === end) return sections;
  return sections.map((s) => ({ ...s, y: line[s.y], h: line[s.y + s.h] - line[s.y] }));
}

export const samePlaces = (a, b) =>
  a.length === b.length &&
  a.every((s, i) => s.x === b[i].x && s.y === b[i].y && s.w === b[i].w && s.h === b[i].h);

// One step with the arrow keys. A step down goes on until the order changes: a single row
// down often only leaves an empty row, which disappears again.
export function stepSection(sections, key, dx, dy) {
  const old = sections.find((s) => s.key === key);
  if (!old) return sections;
  const end = Math.max(...sections.map((s) => s.y + s.h));
  for (let n = 1; n === 1 || (dy > 0 && old.y + n <= end); n++) {
    const out = placeSection(sections, key, { x: old.x + dx * n, y: old.y + dy * n });
    if (!samePlaces(out, sections)) return out;
  }
  return sections;
}

// Draws any stored list safely: missing or silly numbers are replaced, overlaps resolved.
// A tidy list comes back as it was.
export function tidySections(sections, sizeOf = () => ({ w: 4, h: 3 })) {
  const ok = Number.isInteger;
  const end = Math.max(0, ...sections.map((s) => (ok(s.y) && ok(s.h) ? Math.max(0, s.y) + clamp(s.h, MIN_H, MAX_H) : 0)));
  const fitted = sections.map((s) => {
    const size = sizeOf(s.key);
    return fit({
      ...s,
      x: ok(s.x) ? s.x : 0,
      y: ok(s.y) ? s.y : end,
      w: ok(s.w) ? s.w : size.w,
      h: ok(s.h) ? s.h : size.h,
    });
  });
  const placed = [];
  for (const s of readingOrder(fitted)) placed.push(firstFreeBelow(s, placed));
  return dropEmptyRows(inOrderOf(sections, placed));
}

// Index of the column or row at `px` from the grid's start, all of them `size` px.
export const trackAt = (size, gap, px) => Math.max(0, Math.floor(px / (size + gap)));
