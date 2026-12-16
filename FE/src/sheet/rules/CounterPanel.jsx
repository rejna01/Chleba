import { useEffect, useRef, useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";
import Panel from "../ui/Panel.jsx";
import { MOST, RESTS, validMax } from "./resources.js";

// One resource: a new own counter (`resource` is {}), a change of one, or a correction of a
// calculated one. onSave gets only what differs from the rules.
export default function CounterPanel({ resource, onSave, onHide, onReset, onRemove, onClose }) {
  const { rules } = resource; // only calculated ones have them
  const byRules = rules?.max === Infinity ? "∞" : rules?.max ?? "";
  const [name, setName] = useState(resource.name || "");
  const before = Number.isFinite(resource.max) ? String(resource.max) : "";
  const [max, setMax] = useState(before);
  const [rest, setRest] = useState(resource.rest || "long");
  const [removing, setRemoving] = useState(false);
  const first = useRef(null);
  const isNew = !resource.id;
  // an opening window puts the focus on its "Zavřít"
  useEffect(() => {
    if (isNew) first.current?.focus();
  }, [isNew]);
  const amount = max.trim() === "" && rules ? null : Number(max);
  const ready = (amount === null || validMax(amount)) && Boolean(name.trim());
  const changed = name !== (resource.name || "") || rest !== (resource.rest || "long") || max !== before;

  const save = (e) => {
    e.preventDefault();
    if (!ready) return;
    if (!rules) onSave({ name: name.trim(), max: amount, rest });
    else onSave({ ...(amount !== null && amount !== rules.max && { max: amount }), ...(rest !== rules.rest && { rest }) });
    onClose();
  };
  const then = (action) => () => {
    action();
    onClose();
  };

  return (
    <Panel title={rules ? resource.name : resource.id ? "Upravit počítadlo" : "Nové počítadlo"} onClose={onClose} keepOpen={changed}>
      <form className={Styles.counter} onSubmit={save}>
        {!rules && (
          <label>
            Název
            <input ref={first} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label>
          Počet
          <input inputMode="numeric" value={max} placeholder={String(byRules)} onChange={(e) => setMax(e.target.value)} />
        </label>
        {max.trim() !== "" && !validMax(amount) && <p className={Styles.warning}>Počet je celé číslo od 1 do {MOST}.</p>}
        <label>
          Obnovuje se
          <select value={rest} onChange={(e) => setRest(e.target.value)}>
            {Object.entries(RESTS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className={Panels.actions}>
          <button type="submit" className={Panels.main} disabled={!ready}>
            {resource.id ? "Uložit" : "Přidat"}
          </button>
          {rules && (
            <>
              <button type="button" onClick={then(onHide)}>
                Skrýt
              </button>
              <button type="button" onClick={then(onReset)}>
                Podle pravidel
              </button>
            </>
          )}
          {resource.own && !removing && (
            <button type="button" onClick={() => setRemoving(true)}>
              Odebrat
            </button>
          )}
        </div>
        {removing && (
          <div role="alert" className={Panels.actions}>
            Opravdu odebrat {resource.name}?
            <button type="button" onClick={then(onRemove)}>
              Ano
            </button>
            <button type="button" onClick={() => setRemoving(false)}>
              Ne
            </button>
          </div>
        )}
      </form>
    </Panel>
  );
}
