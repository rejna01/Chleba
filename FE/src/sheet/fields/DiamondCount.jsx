import LiveStyles from "../../dnd/live/DmToasts.module.css";
import { offer } from "../rules/slots.js";
import { slotInfo } from "../values.js";
import SheetText from "./SheetText.jsx";

// Spell slots of one level: total as a number, expended as filled diamonds.
// If the stored values aren't whole numbers (old free text), shows both as plain inputs.
// `calculated`: the total by the rules. It shows in an empty field and is stored with the first
// used slot (`onFill`: only into an empty field); beside a different number it is only offered (`offers`: not while arranging boxes).
export default function DiamondCount({ totalId, expendedId, values, calculated, editable, offers, onSave, onFill, flash }) {
  const stored = values[totalId];
  const empty = !String(stored ?? "").trim();
  const info = slotInfo(empty && calculated ? calculated : stored, values[expendedId]);
  const other = editable && offers ? offer(stored, calculated) : null;
  const use = (n) => {
    if (!editable) return;
    if (empty) onFill(totalId, String(info.total));
    onSave(expendedId, String(info.expended === n ? n - 1 : n));
  };
  const total = (
    <>
      <SheetText
        id={totalId}
        value={stored}
        editable={editable}
        onSave={onSave}
        flash={flash.has(totalId)}
        placeholder={calculated ? String(calculated) : undefined}
        className="sheet-slot-total"
      />
      {other !== null && (
        <button
          type="button"
          className="sheet-mini"
          aria-label={`Použít vypočítané: ${other}`}
          title={`Použít vypočítané: ${other}`}
          onClick={() => onSave(totalId, String(other))}
        >
          ↻ {other}
        </button>
      )}
    </>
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
      <span className={`sheet-diamonds ${flash.has(expendedId) ? LiveStyles.flash : ""}`} data-calculated={(empty && info.total > 0) || undefined}>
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
              onClick={() => use(n)}
            />
          );
        })}
      </span>
    </span>
  );
}
