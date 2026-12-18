import SheetText from "../fields/SheetText.jsx";
import Check from "../fields/Check.jsx";
import { fieldType } from "../catalogue.js";
import { labelOf } from "./labels.js";

// Small helpers shared by the section components. `p` is the section's props object:
// { section, values, editable, onSave, flash, charId, matchers, onEntity }.


export function Text({ p, id, tooltips = false, ...rest }) {
  return (
    <SheetText
      id={id}
      value={p.values[id]}
      editable={p.editable}
      onSave={p.onSave}
      flash={p.flash.has(id)}
      matchers={tooltips ? p.matchers : undefined}
      onEntity={tooltips ? p.onEntity : undefined}
      {...rest}
    />
  );
}

export function Tick({ p, id, label, calculated }) {
  const t = fieldType(id);
  const kind = t === "check3" || t === "inspiration" ? t : "check";
  return (
    <Check
      id={id}
      value={p.values[id]}
      kind={kind}
      editable={p.editable}
      onSave={p.onSave}
      flash={p.flash.has(id)}
      label={label}
      calculated={calculated}
    />
  );
}

// `list` comes from useRows.
export function RowButtons({ p, list }) {
  if (!p.editable) return null;
  return (
    <span className="sheet-row-buttons">
      <button type="button" className="sheet-add" onClick={list.add}>
        + row
      </button>
      {list.remove && (
        <button type="button" className="sheet-add" title="Remove the last empty row" onClick={list.remove}>
          − row
        </button>
      )}
    </span>
  );
}

export function Labelled({ p, id, children }) {
  return (
    <label className="sheet-row sheet-labelled">
      <span className="sheet-label">{labelOf(p, id)}</span>
      <span className="sheet-grow">{children ?? <Text p={p} id={id} />}</span>
    </label>
  );
}
