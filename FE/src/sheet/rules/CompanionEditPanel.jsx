import { useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";
import Panel from "../ui/Panel.jsx";
import { changedParts } from "./companionList.js";
import OwnCompanion from "./OwnCompanion.jsx";

const valid = (text) => text.trim() === "" || (/^\d{1,4}$/.test(text.trim()) && Number(text) >= 1);
const value = (text) => (text.trim() === "" ? null : Number(text));

function Fields({ companion, ac, hp, onSave, onDirty }) {
  const [label, setLabel] = useState(companion.label || "");
  const [typed, setTyped] = useState({ ac: String(companion.typed?.ac ?? ""), hp: String(companion.typed?.hp ?? "") });
  const [before] = useState({ label: companion.label || "", typed: { ac: value(typed.ac), hp: value(typed.hp) } });
  const byRules = { ac: ac.byRules ?? ac.text, hp: hp.byRules ?? hp.max ?? hp.text };
  const ready = valid(typed.ac) && valid(typed.hp);
  const number = (key, title) => (
    <label>
      {title}
      <input
        inputMode="numeric"
        value={typed[key]}
        placeholder={String(byRules[key])}
        onChange={(e) => {
          onDirty(true);
          setTyped({ ...typed, [key]: e.target.value });
        }}
      />
    </label>
  );
  return (
    <form
      className={Styles.counter}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSave({ ...changedParts({ label: before.label }, { label: label.trim() }), typed: changedParts(before.typed, { ac: value(typed.ac), hp: value(typed.hp) }) });
      }}
    >
      <label>
        Jméno
        <input
          value={label}
          placeholder={companion.name}
          onChange={(e) => {
            onDirty(true);
            setLabel(e.target.value);
          }}
        />
      </label>
      {number("ac", "AC")}
      {number("hp", "Maximum HP")}
      <p className={Panels.note}>Prázdné pole znamená číslo podle pravidel.</p>
      {!ready && <p className={Styles.warning}>AC i HP jsou celá čísla od 1.</p>}
      <div className={Panels.actions}>
        <button type="submit" className={Panels.main} disabled={!ready}>
          Uložit
        </button>
      </div>
    </form>
  );
}

// Changes one companion: its name and the player's own numbers, or all of one typed by hand.
// `ac` and `hp` are from its statblock.
export default function CompanionEditPanel({ companion, ac, hp, onSave, onRemove, onClose }) {
  const [dirty, setDirty] = useState(false);
  const [removing, setRemoving] = useState(false);
  const name = companion.label || companion.name;
  const save = (part) => {
    onSave(part);
    onClose();
  };
  return (
    <Panel title={name} onClose={onClose} keepOpen={dirty}>
      {companion.own ? (
        <OwnCompanion companion={companion} action="Uložit" onSave={save} onDirty={setDirty} />
      ) : (
        <Fields companion={companion} ac={ac} hp={hp} onSave={save} onDirty={setDirty} />
      )}
      <div className={`${Panels.actions} ${Styles.search}`}>
        {removing ? (
          <div role="alert" className={Panels.actions}>
            Opravdu odebrat {name}?
            <button
              type="button"
              onClick={() => {
                onRemove();
                onClose();
              }}
            >
              Ano
            </button>
            <button type="button" onClick={() => setRemoving(false)}>
              Ne
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setRemoving(true)}>
            Odebrat
          </button>
        )}
      </div>
    </Panel>
  );
}
