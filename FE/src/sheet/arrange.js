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

// Puts one box somewhere else or gives it another size; the others make room:
// when it goes down, a box in its way goes above it if there is space, otherwise below.
export function placeSection(sections, key, rect) {
  const old = sections.find((s) => s.key === key);
  if (!old) return sections;
  // resizing stops at the page's edge instead of shifting the box
  const wanted = { ...old, ...rect };
  if (rect.x === undefined) wanted.w = Math.min(wanted.w, COLUMNS - old.x);
  const moved = fit(wanted);
  const others = sections.filter((s) => s.key !== key);
  const placed = [moved];
  for (const s of readingOrder(others)) {
    const above = { ...s, y: moved.y - s.h };
    const fitsAbove =
      moved.y > old.y &&
      overlap(s, moved) &&
      above.y >= 0 &&
      ![...placed, ...others].some((o) => o.key !== s.key && overlap(o, above));
    placed.push(fitsAbove ? above : firstFreeBelow(s, placed));
  }
  return dropEmptyRows(inOrderOf(sections, placed));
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

// Index of the grid column or row at `px` from the grid's start. `sizes` are the drawn sizes;
// below the last row, rows of `extra` px are assumed.
export function trackAt(sizes, gap, px, extra = 24) {
  let start = 0;
  for (let i = 0; i < sizes.length; i++) {
    start += sizes[i] + gap;
    if (px < start) return i;
  }
  return sizes.length + Math.floor((px - start) / (extra + gap));
}
