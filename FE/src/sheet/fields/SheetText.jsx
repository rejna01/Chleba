import { useLayoutEffect, useMemo, useRef, useState } from "react";
import LiveStyles from "../../dnd/live/DmToasts.module.css";
import { fieldType } from "../catalogue.js";
import { matchEntities } from "../matchEntities.js";
import { blurSave, fitChars } from "../values.js";

// A text, number or long-text field. Saves when it loses focus (or on Enter for one line).
// When not being edited, known spells/feats/items in the text are hoverable for tooltips.
export default function SheetText({
  id,
  value,
  editable,
  onSave,
  flash = false,
  matchers,
  onEntity,
  placeholder,
  className = "",
}) {
  const type = fieldType(id);
  const long = type === "longtext";
  const stored = value == null ? "" : String(value);
  const [draft, setDraft] = useState(stored);
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState(false);
  const ref = useRef(null);

  // follow changes from outside (DM Screen, another device) while not editing
  const [seen, setSeen] = useState(stored);
  if (stored !== seen) {
    setSeen(stored);
    if (!editing || !typed) setDraft(stored);
  }

  useLayoutEffect(() => {
    const el = ref.current;
    if (long && el) {
      // the text's own height; the box then stretches the field over the space that is left
      el.style.flex = "none";
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
      el.style.flex = "";
    }
  }, [long, draft, editing]);

  const commit = () => {
    setEditing(false);
    const save = blurSave({ typed, editable, draft, stored });
    setTyped(false);
    setDraft(stored); // a saved text comes back as the new stored value, perhaps tidied up
    if (save !== null) onSave(id, save);
  };

  const cls = `sheet-input ${long ? "sheet-textarea" : ""} ${type === "number" ? "sheet-number" : ""} ${
    flash ? LiveStyles.flash : ""
  } ${className}`;

  const showParts = Boolean(!editing && matchers?.length && onEntity && draft);
  // kept between renders: hovering a name redraws the whole sheet, and texts can be long
  const parts = useMemo(
    () =>
      showParts &&
      matchEntities(draft, matchers).map((p, i) =>
        p.entity ? (
          <span
            key={i}
            className="sheet-entity"
            onMouseEnter={() => onEntity(p.entity)}
            onMouseLeave={() => onEntity(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              onEntity(p.entity);
            }}
          >
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      ),
    [showParts, draft, matchers, onEntity],
  );
  if (showParts) {
    return (
      <div
        className={`${cls} sheet-display`}
        tabIndex={editable ? 0 : -1}
        onClick={() => editable && setEditing(true)}
        onFocus={() => editable && setEditing(true)}
      >
        {parts}
      </div>
    );
  }

  const common = {
    ref,
    className: cls,
    value: draft,
    placeholder,
    title: draft.trim() ? undefined : placeholder, // a longer one doesn't fit
    readOnly: !editable,
    autoFocus: editing,
    "aria-label": id,
    onChange: (e) => {
      setDraft(e.target.value);
      setTyped(true);
    },
    onFocus: () => {
      setEditing(true);
      setTyped(false);
    },
    onBlur: commit,
  };
  return long ? (
    <textarea {...common} rows={1} />
  ) : (
    <input
      {...common}
      style={{ "--chars": fitChars(draft) }}
      inputMode={type === "number" ? "numeric" : undefined}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}
