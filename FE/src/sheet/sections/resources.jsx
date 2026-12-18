import { useEffect, useRef, useState } from "react";
import Frame from "../ui/Frame.jsx";
import RulesState from "../rules/RulesState.jsx";
import { RESTS } from "../rules/resources.js";
import { RESTED } from "../rules/rest.js";
import { useDraft } from "../ui/useDraft.js";

const MOST_BOXES = 10; // more than this is a number

function Boxes({ r, editable, onUse }) {
  const click = (n) => editable && onUse(r.id, r.used === n ? n - 1 : n);
  return (
    <span className="sheet-diamonds">
      {Array.from({ length: r.max }, (_, i) => i + 1).map((n) => (
        <span
          key={n}
          className="sheet-check"
          data-state={n <= r.used ? 1 : 0}
          role="checkbox"
          aria-checked={n <= r.used}
          aria-disabled={!editable}
          aria-label={`${r.name} ${n}`}
          tabIndex={editable ? 0 : -1}
          onClick={() => click(n)}
          onKeyDown={(e) => {
            if (e.key !== " " && e.key !== "Enter") return;
            e.preventDefault();
            click(n);
          }}
        />
      ))}
    </span>
  );
}

function Left({ r, editable, onUse }) {
  const left = r.max - r.used;
  const field = useDraft(String(left), (text) => {
    if (/^\d+$/.test(text.trim())) onUse(r.id, r.max - Math.min(r.max, Number(text)));
  });
  return (
    <label className="sheet-resource-left">
      Zbývá {editable ? <input inputMode="numeric" aria-label={`Zbývá: ${r.name}`} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} {...field} /> : left} / {r.max}
    </label>
  );
}

export function Amount(props) {
  const { r } = props;
  if (r.max === null) return <span className="sheet-resource-missing">Doplň {r.missing}</span>;
  if (r.max === Infinity) return <span>∞</span>;
  return r.max > MOST_BOXES ? <Left {...props} /> : <Boxes {...props} />;
}

function Resource({ r, p, changing }) {
  const info = [r.from !== r.name && r.from, RESTS[r.rest], r.text && "z textu"].filter(Boolean).join(" · ");
  return (
    <div className="sheet-resource" data-hidden={r.hidden}>
      <span className="sheet-resource-name">
        {r.name}
        <small>{info}</small>
      </span>
      <span className="sheet-resource-use">
        {p.onForms && r.id === p.forms.resource?.id && (
          <button type="button" className="sheet-mini" aria-label="Formy Wild Shape" title="Formy" onClick={p.onForms}>
            🐺
          </button>
        )}
        {!r.hidden && <Amount r={r} editable={p.editable} onUse={p.onUse} />}
        {p.editable && !r.hidden && r.used > 0 && (
          <button type="button" className="sheet-mini" aria-label={`Obnovit ${r.name}`} title="Obnovit" onClick={() => p.onUse(r.id, 0)}>
            ↺
          </button>
        )}
        {changing &&
          (r.hidden ? (
            <button type="button" className="sheet-add" aria-label={`Vrátit ${r.name}`} onClick={() => p.onShow(r)}>
              Vrátit
            </button>
          ) : (
            <button type="button" className="sheet-mini" aria-label={`Upravit ${r.name}`} title="Upravit" onClick={() => p.onCounter(r)}>
              ✎
            </button>
          ))}
      </span>
    </div>
  );
}

// What can be used a limited number of times, and how much of it is used.
export function ResourcesSection(p) {
  const [changing, setChanging] = useState(false);
  const { list, picked, needed, rules } = p.resources;
  const canChange = Boolean(p.editable && p.onCounter);
  const shown = list.filter((r) => !r.hidden || (changing && canChange));
  const box = useRef(null);
  // layout mode measures boxes again after a "load" inside them
  useEffect(() => {
    box.current?.dispatchEvent(new Event("load"));
  }, [shown.length, rules.state]);
  return (
    <Frame title={p.section.title}>
      <div ref={box}>
        {!picked && (
          <p className="sheet-feature-info">
            Vyber povolání, ať se tu ukážou jeho schopnosti.{" "}
            {p.editable && p.onPickClass && (
              <button type="button" className="sheet-add" onClick={p.onPickClass}>
                Vybrat povolání
              </button>
            )}
          </p>
        )}
        {needed && rules.state !== "ready" && <RulesState rules={rules} />}
        {picked && rules.state === "ready" && !shown.length && <p className="sheet-feature-info">Zatím nic k počítání.</p>}
        <div className="sheet-resources">
          {shown.map((r) => (
            // another amount starts with a fresh field
            <Resource key={`${r.id}|${r.max}`} r={r} p={p} changing={changing && canChange} />
          ))}
        </div>
        {canChange && (
          <div className="sheet-resource-actions">
            <button type="button" className="sheet-add" onClick={() => p.onCounter({})}>
              + Počítadlo
            </button>
            {p.onRest &&
              ["short", "long"].map((kind) => (
                <button key={kind} type="button" className="sheet-add" onClick={() => p.onRest(kind)}>
                  {RESTED[kind]}
                </button>
              ))}
            {list.length > 0 && (
              <button type="button" className="sheet-add" aria-pressed={changing} onClick={() => setChanging(!changing)}>
                {changing ? "Hotovo" : "Upravit"}
              </button>
            )}
          </div>
        )}
      </div>
    </Frame>
  );
}
