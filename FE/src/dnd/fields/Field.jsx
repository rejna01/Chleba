import RadioCheckbox from "./RadioCheckbox.jsx";
import TextField from "./TextField.jsx";
import ImageField from "./ImageField.jsx";
import LiveStyles from "../live/DmToasts.module.css";

export default function Field({
  field,
  charId,
  saveField,
  editable,
  spellsXPHB,
  setTooltip,
  setTooltipEntity,
  flash = false,
}) {
  return (
    <>
      <foreignObject x={field.x} y={field.y} width={field.w} height={field.h}>
        <div className={flash ? LiveStyles.flash : LiveStyles.still}>
        {field.type === "checkbox" && (
          <RadioCheckbox
            field={field}
            charId={charId}
            id={field.id}
            saveField={saveField}
            editable={editable}
          />
        )}

        {field.type === "img" && (
          <ImageField
            field={field}
            charId={charId}
            saveField={saveField}
            editable={editable}
          />
        )}

        {field.type !== "checkbox" && field.type !== "img" && (
          <TextField
            field={field}
            charId={charId}
            id={field.id}
            saveField={saveField}
            editable={editable}
            spellsXPHB={spellsXPHB}
            setTooltip={setTooltip}
            setTooltipEntity={setTooltipEntity}
          />
        )}
        </div>
      </foreignObject>
    </>
  );
}
