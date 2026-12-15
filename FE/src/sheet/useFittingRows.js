import { useEffect, useRef, useState } from "react";
import { growSections } from "./arrange.js";

export const ROW = 24; // px; every row in layout mode is this high, so nothing shifts while dragging
export const GAP = 6;

const rowsFor = (px) => Math.ceil((px + GAP - 1) / (ROW + GAP));

// How many rows the contents of these boxes need ({ key: rows }).
export function neededRows(boxes) {
  const contents = boxes.map((box) => box.firstElementChild);
  contents.forEach((el) => (el.style.height = "auto"));
  const need = Object.fromEntries(boxes.map((box, i) => [box.dataset.box, rowsFor(contents[i].offsetHeight)]));
  contents.forEach((el) => (el.style.height = ""));
  return need;
}

// Layout mode: a box whose contents don't fit into its rows gets more of them.
export function useFittingRows(grid, sections, values, onGrow) {
  const [loaded, setLoaded] = useState(0); // fonts, pictures and the window's width change heights
  const grow = useRef(onGrow);
  useEffect(() => {
    grow.current = onGrow;
  });
  const active = Boolean(sections);
  useEffect(() => {
    if (!active) return undefined;
    const again = () => setLoaded((n) => n + 1);
    const el = grid.current;
    document.fonts?.ready.then(again);
    el?.addEventListener("load", again, true);
    window.addEventListener("resize", again);
    return () => {
      el?.removeEventListener("load", again, true);
      window.removeEventListener("resize", again);
    };
  }, [active, grid]);
  useEffect(() => {
    if (!sections || !grid.current || getComputedStyle(grid.current).display !== "grid") return;
    const grown = growSections(sections, neededRows([...grid.current.querySelectorAll("[data-box]")]));
    if (grown !== sections) grow.current(grown);
  }, [grid, sections, values, loaded]);
}
