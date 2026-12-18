import { useEffect, useRef, useState } from "react";
import Styles from "./Cheat.module.css";
import { fit, readPlace, startPlace } from "./place.js";
import { remember, remembered } from "./remembered.js";

const STEP = 20;
const ARROWS = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
const screenNow = () => ({ w: document.documentElement.clientWidth, h: window.innerHeight });

// A window over the sheet that doesn't block it: dragged by its header, resized by its corner.
// On a narrow screen the styles make it a sheet from the bottom instead.
// `name` keeps each window's own place; `shift` moves the first place left, beside the cheat sheet.
export default function FloatingWindow({ title, name = "", shift = 0, focusHeader = true, tabs, onClose, children }) {
  const [screen, setScreen] = useState(screenNow);
  const [place, setPlace] = useState(() => readPlace(remembered(name + "place")) || startPlace(screenNow(), shift));
  const header = useRef(null);
  const drag = useRef(null);
  const shown = fit(place, screen);
  useEffect(() => {
    const changed = () => setScreen(screenNow());
    window.addEventListener("resize", changed);
    return () => window.removeEventListener("resize", changed);
  }, []);
  useEffect(() => {
    if (focusHeader) header.current?.focus({ preventScroll: true });
  }, [focusHeader]);

  const moved = ({ resizing, from }, dx, dy) =>
    fit(resizing ? { ...from, w: Math.min(from.w + dx, screen.w - from.x), h: Math.min(from.h + dy, screen.h - from.y) } : { ...from, x: from.x + dx, y: from.y + dy }, screen);
  const handle = (resizing) => ({
    onPointerDown: (e) => {
      if (e.button !== 0 || e.target.closest("button")) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { resizing, from: shown, x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e) => drag.current && setPlace(moved(drag.current, e.clientX - drag.current.x, e.clientY - drag.current.y)),
    onLostPointerCapture: () => {
      if (!drag.current) return;
      drag.current = null;
      remember(name + "place", JSON.stringify(shown));
    },
  });
  const onArrow = (e) => {
    const by = ARROWS[e.key];
    if (!by || e.target !== e.currentTarget) return;
    e.preventDefault();
    const next = moved({ resizing: e.shiftKey, from: shown }, ...by);
    setPlace(next);
    remember(name + "place", JSON.stringify(next));
  };

  return (
    <section
      role="dialog"
      aria-label={title}
      className={Styles.window}
      style={{ "--x": `${shown.x}px`, "--y": `${shown.y}px`, "--w": `${shown.w}px`, "--h": `${shown.h}px` }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <header ref={header} tabIndex={0} title="Táhni, nebo posouvej šipkami" className={Styles.header} onKeyDown={onArrow} {...handle(false)}>
        <strong>{title}</strong>
        {tabs}
        <button type="button" aria-label={`Zavřít: ${title}`} onClick={onClose}>
          ✕
        </button>
      </header>
      <div className={Styles.content}>{children}</div>
      <div className={Styles.corner} aria-hidden="true" {...handle(true)} />
    </section>
  );
}
