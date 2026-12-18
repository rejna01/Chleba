import { useEffect, useMemo, useRef, useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Rules from "../rules/Rules.module.css";
import { weaponOptions } from "./names.js";

const WITH_BONUS = /\+\s*([1-3])(?!\d)/;

// Searches ordinary and magic weapons. "+1 longsword" finds the longsword and keeps the +1.
export default function WeaponChoice({ data, ticked, bookName, start = "", onPick, onCancel }) {
  const [search, setSearch] = useState(start);
  const [everything, setEverything] = useState(false);
  const first = useRef(null);
  // after the window around it has opened, which puts the focus on its "Zavřít"
  useEffect(() => queueMicrotask(() => first.current?.focus()), []);
  const bonus = WITH_BONUS.exec(search)?.[1];
  const { lines, more, hidden } = useMemo(
    () => weaponOptions({ ...data, ticked: everything ? null : ticked, search: search.replace(WITH_BONUS, "").trim() }),
    [data, ticked, everything, search],
  );
  const pick = ({ name, source, magic }) => onPick({ name, source }, bonus && !magic ? `${name} +${bonus}` : name);
  return (
    <>
      <div className={`${Panels.row} ${Rules.search}`}>
        <input ref={first} className={Panels.grow} type="search" placeholder="Hledat zbraň" aria-label="Hledat zbraň" value={search} onChange={(e) => setSearch(e.target.value)} />
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Zpět
          </button>
        )}
      </div>
      <ul className={Rules.list}>
        {lines.map((l) => (
          <li key={`${l.name}|${l.source}`}>
            <button type="button" className={Rules.option} onClick={() => pick(l)}>
              {l.name}
              {l.magic ? ` (+${l.magic})` : ""}
              <small>{[[l.dice, l.type].filter(Boolean).join(" "), l.source && bookName(l.source)].filter(Boolean).join(" · ")}</small>
            </button>
          </li>
        ))}
      </ul>
      {!lines.length && !hidden && <p className={Panels.note}>Nic neodpovídá hledání.</p>}
      {more > 0 && <p className={Panels.note}>A dalších {more}. Upřesni hledání.</p>}
      {hidden > 0 && (
        <p className={Panels.note}>
          Další {hidden} v jiné edici nebo v nevybraných knihách.{" "}
          <button type="button" onClick={() => setEverything(true)}>
            Ukázat
          </button>
        </p>
      )}
    </>
  );
}
