import { useDraft } from "./useDraft.js";

// A note to a feature or a feat.
export default function Note({ title, label, value, editable, onSave }) {
  const field = useDraft(value, onSave);
  if (!editable) return value ? <p className="sheet-feature-note">{value}</p> : null;
  return (
    <label className="sheet-feature-note">
      <span className="sheet-label">{title}</span>
      <textarea rows={field.value.split("\n").length} aria-label={`${title}: ${label}`} {...field} />
    </label>
  );
}
