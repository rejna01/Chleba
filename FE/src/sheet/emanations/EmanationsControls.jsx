import { Fragment, useState } from "react";
import Styles from "./Emanations.module.css";
import Entries from "../rules/Entries.jsx";
import FeatText from "../rules/FeatText.jsx";
import { newId } from "../rules/newId.js";
import SpellText from "../spells/SpellText.jsx";
import { addOwn, changeOwn, removeOwn, switchOff, switchOn } from "./emanations.js";

function AuraText({ aura }) {
  if (aura.entries)
    return (
      <>
        <Entries entries={aura.entries} />
        {aura.parts.map((p) => (
          <Fragment key={p.name}>
            <strong>{p.name}</strong>
            <Entries entries={p.entries} />
          </Fragment>
        ))}
      </>
    );
  if (aura.feat) return <FeatText feat={aura.feat} />;
  if (aura.spell) return <SpellText spell={aura.spell} />;
  return <p className={Styles.own}>{aura.text || (aura.runs === "own" ? "Bez popisu." : "Tuhle schopnost teď v deníku nevidím.")}</p>;
}

// `aura` is null for a new one. `onSave(part)` resolves to whether it was stored.
function OwnForm({ aura, onSave, onClose }) {
  const [part, setPart] = useState({ name: aura?.name ?? "", range: aura?.range ?? "", text: aura?.text ?? "" });
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setPart({ ...part, [key]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    if (!part.name.trim() || saving) return;
    setSaving(true);
    if (await onSave(part)) onClose();
    else setSaving(false); // what was typed stays
  };
  return (
    <form className={Styles.form} onSubmit={save}>
      <input autoFocus aria-label="Název" placeholder="Název" maxLength={60} value={part.name} onChange={set("name")} />
      <input className={Styles.short} aria-label="Dosah" placeholder="Dosah, třeba 10 ft" maxLength={20} value={part.range} onChange={set("range")} />
      <textarea aria-label="Efekt" placeholder="Efekt" rows={2} maxLength={500} value={part.text} onChange={set("text")} />
      <button type="submit" className="sheet-add" disabled={!part.name.trim() || saving}>
        Uložit
      </button>
      <button type="button" className="sheet-add" onClick={onClose}>
        Zrušit
      </button>
    </form>
  );
}

function Aura({ aura, onState }) {
  const [open, setOpen] = useState(false);
  const [doing, setDoing] = useState(""); // "edit" or "remove" of an own one
  const { id, name, range, runs, on, stopped } = aura;
  const details = [aura.bonus, ...aura.parts.map((p) => p.name)].filter(Boolean).join(" · ");
  const own = runs === "own" && onState;
  if (own && doing === "edit")
    return (
      <li>
        <OwnForm aura={aura} onSave={async (part) => (await onState(changeOwn(id, part))).ok} onClose={() => setDoing("")} />
      </li>
    );
  return (
    <li data-off={!on || Boolean(stopped) || undefined}>
      <div className={Styles.row}>
        <button type="button" className={Styles.name} aria-expanded={open} onClick={() => setOpen(!open)}>
          <span aria-hidden="true">{on ? "●" : "○"}</span> <b>{name}</b>
          {range && ` · ${range}`}
          {runs === "spell" && <small> · koncentrace</small>}
          {stopped && <small> · neplatí: {stopped}</small>}
        </button>
        {onState && (runs === "switch" || runs === "own") && (
          <button type="button" className="sheet-add" aria-label={`${on ? "Vypnout" : "Zapnout"} ${name}`} onClick={() => onState(on ? switchOff(id) : switchOn(aura))}>
            {on ? "Vypnout" : "Zapnout"}
          </button>
        )}
        {own && (
          <>
            <button type="button" className="sheet-mini" aria-label={`Upravit ${name}`} title="Upravit" onClick={() => setDoing("edit")}>
              ✎
            </button>
            <button type="button" className="sheet-mini" aria-label={`Odebrat ${name}`} title="Odebrat" onClick={() => setDoing("remove")}>
              ×
            </button>
          </>
        )}
      </div>
      {own && doing === "remove" && (
        <div role="alert" className={Styles.row}>
          Odebrat {name}?
          <button type="button" className="sheet-add" onClick={() => onState(removeOwn(id))}>
            Ano
          </button>
          <button type="button" className="sheet-add" onClick={() => setDoing("")}>
            Ne
          </button>
        </div>
      )}
      {details && <small className={Styles.details}>{details}</small>}
      {open && (
        <div className={Styles.text}>
          <AuraText aura={aura} />
        </div>
      )}
    </li>
  );
}

// The same controls for the box on the sheet and for the window. `auras` from emanations(); without
// `onState` they only show what runs.
export function EmanationsControls({ auras, onState }) {
  const [adding, setAdding] = useState(null); // the id of the new one: the same when it is sent again
  return (
    <div className={Styles.auras}>
      {auras.length ? (
        <ul>
          {auras.map((a) => (
            <Aura key={a.id} aura={a} onState={onState} />
          ))}
        </ul>
      ) : (
        <span className="sheet-feature-info">Žádné.</span>
      )}
      {onState && !adding && (
        <button type="button" className="sheet-add" onClick={() => setAdding(newId())}>
          + Emanation
        </button>
      )}
      {onState && adding && <OwnForm aura={null} onSave={async (part) => (await onState(addOwn({ id: adding, ...part }))).ok} onClose={() => setAdding(null)} />}
    </div>
  );
}
