import { recogniseSpell } from "../spells/names.js";
import { freeCasts } from "../spells/rows.js";
import { Amount } from "./resources.jsx";
import { Text } from "./parts.jsx";

// `p.spells`: { book, lines, matchers, count, onOpen, onSearch, onCount }; the last three are missing while
// arranging boxes, and without editing there is no search.

// The name in a spell row, with the free casts of the spell and the button of its window.
export function SpellName({ p, id }) {
  const { book, matchers, onOpen } = p.spells;
  const text = String(p.rawValues[id] ?? "").trim();
  const spell = recogniseSpell(text, book);
  const counter = text ? freeCasts(p.resources.list, text, spell) : null;
  return (
    <div className="sheet-weapon-name">
      <Text p={{ ...p, matchers }} id={id} tooltips />
      {counter && (
        <span className="sheet-free-casts" title="Zdarma">
          <Amount r={counter} editable={p.editable && Boolean(onOpen)} onUse={p.onUse} />
        </span>
      )}
      {onOpen && (spell || counter) && (
        <button type="button" className="sheet-mini" aria-label={`Kouzlo: ${spell?.name ?? counter.spell}`} title="Kouzlo: text, zdarma, vždy připravené" onClick={() => onOpen(text)}>
          ✦
        </button>
      )}
    </div>
  );
}

export function AddSpell({ p, level }) {
  if (!p.spells.onSearch) return null;
  return (
    <button type="button" className="sheet-add" aria-label={`Přidat kouzlo: ${level ? `Level ${level}` : "Cantrips"}`} onClick={() => p.spells.onSearch(level)}>
      + Kouzlo
    </button>
  );
}

// "Prepared 7 / 9"; nothing for classes without such a number.
export function PreparedCount({ p, className = "" }) {
  const { count, onCount } = p.spells;
  if (!count) return null;
  return (
    <button type="button" className={`sheet-mini ${className}`} disabled={!onCount} title="Která kouzla se počítají" onClick={onCount}>
      Prepared {count.counted.length} / {count.limit}
    </button>
  );
}
