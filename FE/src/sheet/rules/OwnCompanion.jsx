import { useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";

const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
const FIELDS = { ac: "AC", hp: "HP", speed: "Speed" };

const trimmed = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));

// A creature typed by hand: a new one, or a change of one. `onDirty`: something has been written.
export default function OwnCompanion({ companion, action, onSave, onCancel, onDirty }) {
  const [name, setName] = useState(companion?.name || "");
  const { scores: before = {}, ...rest } = companion?.own || {};
  const [own, setOwn] = useState(rest);
  const [scores, setScores] = useState(before);
  const change = (set) => (value) => {
    onDirty?.(true);
    set(value);
  };
  const field = (key) => ({ value: own[key] || "", onChange: (e) => change(setOwn)({ ...own, [key]: e.target.value }) });
  return (
    <form
      className={Styles.choice}
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave({ name: name.trim(), own: { ...trimmed(own), scores: trimmed(scores) } });
      }}
    >
      <label>
        Název
        <input autoFocus value={name} onChange={(e) => change(setName)(e.target.value)} />
      </label>
      <div className={Styles.numbers}>
        {Object.entries(FIELDS).map(([key, label]) => (
          <label key={key}>
            {label}
            <input {...field(key)} />
          </label>
        ))}
      </div>
      <div className={Styles.numbers}>
        {ABILITIES.map((a) => (
          <label key={a}>
            {a.toUpperCase()}
            <input inputMode="numeric" value={scores[a] || ""} onChange={(e) => change(setScores)({ ...scores, [a]: e.target.value })} />
          </label>
        ))}
      </div>
      <label>
        Text
        <textarea rows="5" {...field("text")} />
      </label>
      <div className={Panels.actions}>
        <button type="submit" className={Panels.main} disabled={!name.trim()}>
          {action}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Zrušit
          </button>
        )}
      </div>
    </form>
  );
}
