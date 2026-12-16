import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";
import { origin } from "./books.js";

// The list of classes or subclasses to choose from, out of the ticked books.
export default function ClassChoice({ label, note, options, hidden, bookName, search, onSearch, onPick, onNone, onCancel, onBooks }) {
  return (
    <div className={Styles.choice}>
      <div className={Panels.row}>
        <input
          className={Panels.grow}
          type="search"
          placeholder={label}
          aria-label={label}
          autoFocus
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Zrušit
          </button>
        )}
      </div>
      {note && <p className={Panels.note}>{note}</p>}
      <ul className={Styles.list}>
        {onNone && (
          <li>
            <button type="button" className={Styles.option} onClick={onNone}>
              Bez podtřídy
            </button>
          </li>
        )}
        {options.map((o) => (
          <li key={`${o.name}|${o.source}`}>
            <button type="button" className={Styles.option} onClick={() => onPick(o)}>
              {o.name}
              <small>{origin(bookName(o.source), o.edition)}</small>
            </button>
          </li>
        ))}
      </ul>
      {!options.length && !hidden && <p className={Panels.note}>Nic neodpovídá hledání.</p>}
      {hidden > 0 && (
        <p className={Panels.note}>
          Další {hidden} v nevybraných knihách.{" "}
          <button type="button" onClick={onBooks}>
            Vybrat knihy
          </button>
        </p>
      )}
    </div>
  );
}
