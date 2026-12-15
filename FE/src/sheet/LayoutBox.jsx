import { useEffect, useRef } from "react";
import Styles from "./Layout.module.css";
import { pageTitle } from "./editPages.js";
import { dropPlace, placeSection, samePlaces, stepSection, trackAt, COLUMNS, MIN_H, MIN_W } from "./arrange.js";
import { neededRows, GAP, ROW } from "./useFittingRows.js";

const EDGE = 60; // px from the window's edge where dragging scrolls the page
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// one drag at a time, also with more fingers on the screen
const oneDrag = (() => {
  let busy = false;
  return { isBusy: () => busy, set: (on) => (busy = on) };
})();

const pageAt = (x, y) =>
  document
    .elementsFromPoint(x, y)
    .map((el) => el.closest("[data-page-id]"))
    .find(Boolean)?.dataset.pageId;

// Where the box would go: { x, y } for moving, { w, h } for resizing.
function rectAt(drag, section, sections, grid) {
  const area = grid.getBoundingClientRect();
  const column = (area.width - GAP * (COLUMNS - 1)) / COLUMNS;
  const left = drag.x - drag.dx - area.left;
  const top = drag.y - drag.dy - area.top;
  if (drag.mode === "move") {
    const x = Math.min(trackAt(column, GAP, left + column / 2), COLUMNS - section.w);
    const pointer = {
      x: Math.min(trackAt(column, GAP, drag.x - area.left), COLUMNS - 1),
      y: trackAt(ROW, GAP, drag.y - area.top),
    };
    return dropPlace(sections, section.key, { x, y: trackAt(ROW, GAP, top + ROW / 2) }, pointer);
  }
  const w = trackAt(column, GAP, left - column / 2) - section.x + 1;
  const h = trackAt(ROW, GAP, top - ROW / 2) - section.y + 1;
  return { w: Math.min(Math.max(w, MIN_W), COLUMNS - section.x), h: Math.max(h, drag.minH) };
}

// One box in layout mode: a strip to drag it by (or the arrow keys), a corner to resize it
// (or Shift+arrows). Nothing moves until the drag ends; onTarget shows where it would go.
export default function LayoutBox({ section, title, sections, pages, pageId, onSections, onTarget, onHide, onMoveToPage, children }) {
  const box = useRef(null);
  const drag = useRef(null);
  const strip = useRef(null);
  const refocus = useRef(false);
  // changing the order moves the element in the page, which drops the keyboard focus
  useEffect(() => {
    if (refocus.current) strip.current.focus();
    refocus.current = false;
  });

  const stop = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return null;
    oneDrag.set(false);
    clearInterval(d.timer);
    window.removeEventListener("keydown", d.onKey, true);
    onTarget(null);
    return d;
  };
  useEffect(
    () => () => {
      if (!drag.current) return;
      oneDrag.set(false);
      clearInterval(drag.current.timer);
      window.removeEventListener("keydown", drag.current.onKey, true);
      drag.current = null;
      onTarget(null);
    },
    [onTarget],
  );

  const update = () => {
    const d = drag.current;
    if (!d) return;
    d.page = d.mode === "move" ? pageAt(d.x, d.y) : undefined;
    d.rect = rectAt(d, section, sections, box.current.closest("[data-grid]"));
    d.result = placeSection(sections, section.key, d.rect);
    const { x, y, w, h } = samePlaces(d.result, sections) ? section : { ...section, ...d.rect };
    onTarget(d.page ? { page: d.page } : { x, y, w, h });
  };

  const minRows = () => Math.max(MIN_H, neededRows([box.current])[section.key]);

  const start = (mode) => (e) => {
    if (oneDrag.isBusy() || e.button !== 0 || e.target.closest("button, select")) return;
    oneDrag.set(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = box.current.getBoundingClientRect();
    const onKey = (ev) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      stop();
    };
    const timer = setInterval(() => {
      const d = drag.current;
      if (!d?.moved || d.page) return;
      // never past the page's end: the box would grow or move on as long as the pointer is there
      const end = box.current.closest("[data-grid]").getBoundingClientRect().bottom;
      const by = d.y < EDGE ? -12 : d.y > window.innerHeight - EDGE && end > window.innerHeight ? 12 : 0;
      if (!by) return;
      window.scrollBy(0, by);
      update();
    }, 16);
    window.addEventListener("keydown", onKey, true);
    drag.current = {
      mode,
      minH: minRows(), // a box can't be lower than its contents
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      dx: e.clientX - (mode === "move" ? r.left : r.right),
      dy: e.clientY - (mode === "move" ? r.top : r.bottom),
      moved: false,
      timer,
      onKey,
    };
  };
  const move = (e) => {
    const d = drag.current;
    if (d?.pointer !== e.pointerId) return;
    // a click with a shaky hand is not a drag
    if (!d.moved && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 5) return;
    d.moved = true;
    d.x = e.clientX;
    d.y = e.clientY;
    update();
  };
  const end = (e) => {
    if (drag.current?.pointer !== e.pointerId) return;
    if (drag.current.moved) update(); // the other boxes may have changed since the last move
    const d = stop();
    if (!d.moved) return;
    if (d.page) {
      if (d.page !== pageId) onMoveToPage(d.page);
    } else if (!samePlaces(d.result, sections)) onSections(d.result);
  };
  const handlers = (mode) => ({
    onPointerDown: start(mode),
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: (e) => drag.current?.pointer === e.pointerId && stop(),
    onLostPointerCapture: (e) => drag.current?.pointer === e.pointerId && stop(),
  });

  const onKeyDown = (e) => {
    const step = ARROWS[e.key];
    if (!step || e.target !== e.currentTarget) return;
    e.preventDefault();
    const [dx, dy] = step;
    const next = e.shiftKey
      ? placeSection(sections, section.key, { w: section.w + dx, h: dy < 0 ? Math.max(section.h + dy, minRows()) : section.h + dy })
      : stepSection(sections, section.key, dx, dy);
    if (samePlaces(next, sections)) return;
    refocus.current = true;
    onSections(next);
  };

  const otherPages = pages.filter((p) => p.type === "sheet" && p.id !== pageId);
  return (
    <div ref={box} className={Styles.box} data-box={section.key}>
      <div inert className={Styles.content}>
        {children}
      </div>
      <div
        ref={strip}
        className={Styles.strip}
        tabIndex={0}
        role="group"
        aria-label={`${title}: šipky posouvají, Shift a šipky mění velikost`}
        title="Táhni pro přesun"
        onKeyDown={onKeyDown}
        {...handlers("move")}
      >
        <span className={Styles.stripTitle}>{title}</span>
        {otherPages.length > 0 && (
          <select
            aria-label={`Přesunout na stránku: ${title}`}
            title="Přesunout na stránku…"
            value=""
            onChange={(e) => onMoveToPage(e.target.value)}
          >
            <option value="" disabled>
              ⇄
            </option>
            {otherPages.map((p) => (
              <option key={p.id} value={p.id}>
                {pageTitle(p)}
              </option>
            ))}
          </select>
        )}
        <button type="button" title="Skrýt" aria-label={`Skrýt: ${title}`} onClick={onHide}>
          ✕
        </button>
      </div>
      <div className={Styles.corner} title="Táhni pro změnu velikosti" {...handlers("resize")} />
    </div>
  );
}
