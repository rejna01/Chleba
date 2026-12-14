import ImageField from "../../dnd/fields/ImageField.jsx";

// Portrait / picture field: the old sheet's image upload, sized by its section.
export default function Portrait({ id, value, editable, charId }) {
  return (
    <div className="sheet-portrait">
      <ImageField field={{ id, value: value || null }} charId={charId} editable={editable} />
    </div>
  );
}
