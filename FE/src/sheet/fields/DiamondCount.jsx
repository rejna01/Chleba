import LiveStyles from "../../dnd/live/DmToasts.module.css";
import { slotInfo } from "../values.js";
import SheetText from "./SheetText.jsx";

// Spell slots of one level: total as a number, expended as filled diamonds.
// If the stored values aren't whole numbers (old free text), shows both as plain inputs.
export default function DiamondCount({ totalId, expendedId, values, editable, onSave, flash }) {
  const info = slotInfo(values[totalId], values[expendedId]);
  const total = (
    <SheetText
      id={totalId}
      value={values[totalId]}
      editable={editable}
      onSave={onSave}
      flash={flash.has(totalId)}
      className="sheet-slot-total"
    />
  );
  if (!info) {
    return (
      <span className="sheet-slots">
        {total}
        <SheetText
          id={expendedId}
          value={values[expendedId]}
          editable={editable}
          onSave={onSave}
          flash={flash.has(expendedId)}
          className="sheet-slot-total"
        />
      </span>
    );
  }
  return (
    <span className="sheet-slots">
      {total}
      <span className={`sheet-diamonds ${flash.has(expendedId) ? LiveStyles.flash : ""}`}>
        {Array.from({ length: info.total }, (_, i) => {
          const n = i + 1;
          return (
            <span
              key={n}
              className="sheet-check"
              data-state={n <= info.expended ? 1 : 0}
              role="checkbox"
              aria-checked={n <= info.expended}
              aria-label={`${expendedId} ${n}`}
              tabIndex={editable ? 0 : -1}
              onClick={() => editable && onSave(expendedId, String(info.expended === n ? n - 1 : n))}
            />
          );
        })}
      </span>
    </span>
  );
}
