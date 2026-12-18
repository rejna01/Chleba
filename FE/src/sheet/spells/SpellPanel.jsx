import { useState } from "react";
import Panel from "../ui/Panel.jsx";
import Panels from "../ViewsPanel.module.css";
import Rules from "../rules/Rules.module.css";
import Styles from "./Spells.module.css";
import { addCounter, editCounter, removeCounter } from "../rules/counters.js";
import { newId } from "../rules/newId.js";
import { MOST, RESTS, validMax } from "../rules/resources.js";
import { spellKey } from "./names.js";
import { alwaysBy } from "./prepared.js";
import { readSpells, setAlways } from "./rows.js";
import SpellText, { SpellFacts } from "./SpellText.jsx";

// One spell: its text, the counter of its free casts and whether it is always prepared.
// `spell` is null for a name the data doesn't know, which can be here only for its `counter`.
// `preparedBy`: what preparedCount needs. `onCounters` resolves to whether it was stored.
export default function SpellPanel({ spell, counter, preparedBy, onCounters, onState, error, reminder, onClose }) {
  // as it was when the window opened; the same id when a failed save is tried again
  const [start] = useState(() => {
    const name = spell?.name ?? counter.spell;
    return {
      name,
      id: counter?.id ?? newId(),
      max: counter ? String(counter.max) : "",
      rest: counter?.rest ?? "long",
      rules: alwaysBy(name, { ...preparedBy, resources: [] }),
      own: readSpells(preparedBy.values._spells).always[spellKey(name)],
    };
  });
  const { name, id } = start;
  const [max, setMax] = useState(start.max);
  const [rest, setRest] = useState(start.rest);
  const [own, setOwn] = useState(start.own); // the player's choice, undefined for the automatic
  const [saving, setSaving] = useState(false);
  const byItself = Boolean(start.rules || max.trim());
  const ready = max.trim() === "" || validMax(Number(max));
  const counterChanged = max !== start.max || (max.trim() !== "" && rest !== start.rest);

  const save = async (e) => {
    e.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    const part = { max: Number(max), rest };
    const change = max.trim() ? (raw) => editCounter(id, part)(addCounter({ id, name, ...part, spell: name })(raw)) : removeCounter(id);
    const counted = !counterChanged || (await onCounters(change));
    const stored = counted && (own === start.own || (await onState(setAlways(name, own))).ok);
    setSaving(false);
    if (stored) onClose(); // otherwise the message shows and everything stays on screen
  };
  return (
    <Panel title={name} onClose={onClose} keepOpen={counterChanged || own !== start.own}>
      {error}
      {reminder}
      {spell ? (
        <div className={Styles.text}>
          <SpellFacts spell={spell} />
          <SpellText spell={spell} />
        </div>
      ) : (
        <p className={Panels.note}>Tohle kouzlo v datech není.</p>
      )}
      {onState && (
        <form className={Styles.form} onSubmit={save}>
          <div className={Panels.actions}>
            <label>
              Zdarma <input className={Rules.roll} inputMode="numeric" aria-label="Kolikrát zdarma" value={max} onChange={(e) => setMax(e.target.value)} />
            </label>
            ×
            <select aria-label="Obnovuje se" value={rest} onChange={(e) => setRest(e.target.value)}>
              {Object.entries(RESTS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          {!ready && <p className={Rules.warning}>Počet je celé číslo od 1 do {MOST}, nebo nic.</p>}
          {spell?.level !== 0 && (
            <label className={Styles.tick}>
              <input type="checkbox" checked={own ?? byItself} onChange={(e) => setOwn(e.target.checked === byItself ? undefined : e.target.checked)} />
              <span>
                Vždy připravené (nepočítá se do Prepared)
                {start.rules && <small>Podle pravidel: {start.rules}</small>}
              </span>
            </label>
          )}
          <div className={Panels.actions}>
            <button type="submit" className={Panels.main} disabled={!ready || saving}>
              Uložit
            </button>
            <button type="button" onClick={onClose}>
              Zrušit
            </button>
          </div>
        </form>
      )}
    </Panel>
  );
}
