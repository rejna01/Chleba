import { useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";
import Panel from "../ui/Panel.jsx";
import FeatChoice from "./FeatChoice.jsx";
import RulesState from "./RulesState.jsx";

function Own({ own, setOwn, onAdd }) {
  if (!own)
    return (
      <button type="button" onClick={() => setOwn({ name: "", note: "" })}>
        + Vlastní feat
      </button>
    );
  const name = own.name.trim();
  return (
    <form
      className={Styles.choice}
      onSubmit={(e) => {
        e.preventDefault();
        if (!name) return;
        onAdd({ name, ...(own.note.trim() ? { note: own.note } : {}) });
        setOwn(null);
      }}
    >
      <label>
        Název
        <input autoFocus value={own.name} onChange={(e) => setOwn({ ...own, name: e.target.value })} />
      </label>
      <label>
        Text
        <textarea rows="4" value={own.note} onChange={(e) => setOwn({ ...own, note: e.target.value })} />
      </label>
      <div className={Panels.actions}>
        <button type="submit" className={Panels.main} disabled={!name}>
          Přidat vlastní
        </button>
        <button type="button" onClick={() => setOwn(null)}>
          Zrušit
        </button>
      </div>
    </form>
  );
}

// Adds feats from the rules data or the player's own. Stays open, so more can be added at once.
export default function FeatPanel({ rules, error, onClose, ...p }) {
  const [own, setOwn] = useState(null); // the own feat being written: { name, note }
  return (
    <Panel title="Přidat feat" onClose={onClose} keepOpen={Boolean(own?.name || own?.note)}>
      {error && (
        <p role="alert" className={Panels.error}>
          {error}
        </p>
      )}
      {p.feats.length > 0 && <p className={Panels.note}>V seznamu: {p.feats.map((f) => f.name).join(", ")}</p>}
      {rules.index?.feats ? (
        <FeatChoice
          index={rules.index}
          {...p}
          action="Přidat"
          onAdd={({ name, source, level }) => p.onAdd({ name, source, ...(level ? { level } : {}) })}
        />
      ) : (
        <RulesState rules={rules.index ? { state: "missing" } : rules} />
      )}
      <div className={Styles.search}>
        <Own own={own} setOwn={setOwn} onAdd={p.onAdd} />
      </div>
    </Panel>
  );
}
