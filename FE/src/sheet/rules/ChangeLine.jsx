import Styles from "./Rules.module.css";

// One change a window will store: what from, what to, and whether at all.
export default function ChangeLine({ line, onTick, onEdit }) {
  const { label, before, after, ticked, locked, editable, note } = line;
  return (
    <li className={Styles.line} data-off={!ticked || undefined}>
      <label>
        <input type="checkbox" checked={ticked} disabled={locked} onChange={(e) => onTick(e.target.checked)} /> {label}
      </label>
      <span className={Styles.change}>
        {before || "prázdné"} →{" "}
        {editable ? <input aria-label={`Nové: ${label}`} value={after} onChange={(e) => onEdit(e.target.value)} /> : <b>{after || "prázdné"}</b>}
      </span>
      {note && <small>{note}</small>}
    </li>
  );
}
