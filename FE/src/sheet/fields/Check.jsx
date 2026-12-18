import { useRef } from "react";
import LiveStyles from "../../dnd/live/DmToasts.module.css";
import { isChecked, nextCheck3, nextCheck, nextInspiration } from "../values.js";

// A checkbox drawn by the look (circle, diamond, …).
// `calculated`: shown as on, lighter, while nothing is stored; a click then stores that it is off.
// kind "check3": click = proficient, double click = expertise (as the old sheet).
export default function Check({ id, value, kind = "check", editable, onSave, flash = false, label, calculated = false }) {
  const timer = useRef(null);
  const v = value == null ? "" : String(value);
  const bySheet = calculated && !v.trim();
  const state = bySheet ? 1 : kind === "check3" ? (v === "2.0" ? 2 : isChecked(v) ? 1 : 0) : isChecked(v) ? 1 : 0;

  const single = () => {
    if (!editable) return;
    if (kind !== "check3") {
      onSave(id, kind === "inspiration" ? nextInspiration(v) : nextCheck(bySheet ? "1.0" : v));
      return;
    }
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      onSave(id, nextCheck3(v, "single"));
    }, 250);
  };
  const double = () => {
    if (!editable || kind !== "check3") return;
    clearTimeout(timer.current);
    timer.current = null;
    onSave(id, nextCheck3(v, "double"));
  };

  return (
    <span
      className={`sheet-check ${flash ? LiveStyles.flash : ""}`}
      data-state={state}
      data-calculated={bySheet || undefined}
      role="checkbox"
      aria-checked={state > 0}
      aria-label={label || id}
      tabIndex={editable ? 0 : -1}
      onClick={single}
      onDoubleClick={double}
      onKeyDown={(e) => (e.key === " " || e.key === "Enter") && (e.preventDefault(), single())}
    />
  );
}
