import { useState } from "react";
import Panels from "../../sheet/ViewsPanel.module.css";
import Rules from "../../sheet/rules/Rules.module.css";
import Entries from "../../sheet/rules/Entries.jsx";
import RulesState from "../../sheet/rules/RulesState.jsx";
import { origin } from "../../sheet/rules/books.js";
import { matches } from "../../sheet/rules/classes.js";
import { useClassDetails } from "../../sheet/rules/useClassDetails.js";
import Panel from "../../sheet/ui/Panel.jsx";
import { useOriginText } from "./useOrigins.js";

function OriginText({ kind, one }) {
  const { data, ...rules } = useOriginText(kind, one);
  return data ? <Entries entries={data.entries} /> : <RulesState rules={rules} />;
}

function ClassText({ one }) {
  const { details, ...rules } = useClassDetails([one]);
  const [detail] = details;
  if (!detail || typeof detail !== "object") return <RulesState rules={rules} />;
  return <Entries entries={[`Hit Die: d${detail.hd}`, ...detail.features.filter((f) => f.level === 1).map((f) => ({ type: "entries", name: f.name, entries: f.entries }))]} />;
}

function Option({ kind, one, bookName, onPick }) {
  const [open, setOpen] = useState(false);
  return (
    <li className={Rules.feat}>
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>
          {one.name}
          <small>{origin(bookName(one.source), one.edition)}</small>
        </summary>
        {open && (kind === "cls" ? <ClassText one={one} /> : <OriginText kind={kind} one={one} />)}
      </details>
      <button type="button" aria-label={`Vybrat ${one.name}, ${bookName(one.source)}`} onClick={() => onPick({ name: one.name, source: one.source })}>
        Vybrat
      </button>
    </li>
  );
}

// A window to choose a class, species or background: the chosen rules first, the others after them.
export default function PickPanel({ kind, title, list, ticked, edition, bookName, onPick, onBooks, onClose }) {
  const [search, setSearch] = useState("");
  const matching = list.filter((x) => matches(x.name, search));
  const shown = matching.filter((x) => ticked.has(x.source));
  const hidden = matching.length - shown.length;
  const order = (a, b) => (b.edition === edition) - (a.edition === edition) || a.name.localeCompare(b.name) || a.source.localeCompare(b.source);
  const own = kind !== "cls" && search.trim();
  return (
    <Panel title={title} onClose={onClose}>
      <div className={`${Panels.row} ${Rules.search}`}>
        <input className={Panels.grow} type="search" placeholder={kind === "cls" ? "Hledat" : "Hledat, nebo napsat vlastní"} aria-label={`Hledat: ${title}`} autoFocus maxLength={100} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {own && (
        <button type="button" onClick={() => onPick({ name: own, own: true })}>
          Použít „{own}“ jako vlastní
        </button>
      )}
      <ul className={Rules.list}>
        {shown.sort(order).map((one) => (
          <Option key={`${one.name}|${one.source}`} kind={kind} one={one} bookName={bookName} onPick={onPick} />
        ))}
      </ul>
      {!matching.length && <p className={Panels.note}>Nic neodpovídá hledání.</p>}
      <div className={`${Panels.actions} ${Rules.search}`}>
        <button type="button" onClick={onBooks}>
          Vybrat knihy{hidden > 0 && ` (dalších ${hidden} je v nevybraných)`}
        </button>
      </div>
    </Panel>
  );
}
