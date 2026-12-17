import { useEffect, useMemo, useRef } from "react";
import { ITEM_MATCHERS } from "../../dnd/fields/itemMatcher";
import { attune, attunedRows, ignoresClasses, maxAttuned, offered, remarks, ROWS } from "../rules/attunement.js";
import Frame from "../ui/Frame.jsx";
import { Text } from "./parts.jsx";

const ITEMS = ITEM_MATCHERS.map((m) => m.entity);

// What the character is attuned to, with what the rules say to it. Nothing is forbidden.
export function AttunementSection(p) {
  const { values, rawValues, turn, state, offers } = p;
  const { picks, details, index } = turn;
  const { old2014, onState } = state;
  const max = maxAttuned(picks, details);
  const count = attunedRows(values).length;
  const rows = ROWS.filter((id, i) => i < max || (values[id] || "").trim());
  const said = remarks(
    rows.map((id) => values[id]),
    { items: ITEMS, classes: picks.map((c) => c.name), ignores: ignoresClasses(picks, details), old2014 },
  );
  const others = useMemo(() => (offers ? offered(rawValues, { items: ITEMS, old2014, feats: index?.feats }) : []), [offers, rawValues, old2014, index]);
  const full = ROWS.slice(0, max).every((id) => (values[id] || "").trim());

  const box = useRef(null);
  const height = `${rows.length}|${said.map((r) => r?.text).join()}|${others.length}`;
  // layout mode measures boxes again after a "load" inside them
  useEffect(() => {
    box.current?.dispatchEvent(new Event("load"));
  }, [height]);

  return (
    <Frame title={`${p.section.title} ${count} / ${max}`}>
      <div ref={box}>
        {rows.map((id, i) => (
          <div key={id}>
            <div className="sheet-row">
              <span className="sheet-check" data-state={(values[id] || "").trim() ? 1 : 0} aria-hidden="true" />
              <Text p={p} id={id} tooltips />
            </div>
            {said[i] && (
              <p className="sheet-feature-info">
                {said[i].warn && "⚠ "}
                {said[i].text}
              </p>
            )}
          </div>
        ))}
        {count > max && <p className="sheet-feature-info">⚠ Naladěno víc, než smíš.</p>}
        {others.length > 0 && (
          <details className="sheet-feature">
            <summary>Mohl by ses naladit ({others.length})</summary>
            {others.map((name) => (
              <div key={name} className="sheet-with-button">
                <span>{name}</span>
                {onState && (
                  <button type="button" className="sheet-add" disabled={full} title={full ? "Není volný řádek" : undefined} onClick={() => onState(attune(name, max))}>
                    + Naladit
                  </button>
                )}
              </div>
            ))}
          </details>
        )}
      </div>
    </Frame>
  );
}
