import { useMemo, useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";
import Panel from "../ui/Panel.jsx";
import FeatText from "./FeatText.jsx";
import RulesState from "./RulesState.jsx";
import { tickedBooks } from "./books.js";
import { featOptions, foundFeats, hasSameName, needsText, unmet } from "./feats.js";

const CATEGORIES = ["Origin", "General", "Fighting Style", "Epic Boon", "Dragonmark", "Dark Gift"];

function Option({ feat, values, feats, bookName, onAdd }) {
  const [open, setOpen] = useState(false);
  const has = hasSameName(feat.name, feats);
  const needs = needsText(feat);
  const missing = !has && unmet(feat, values, feats);
  const book = bookName(feat.source);
  const origin = [book, !book.includes(feat.edition) && feat.edition, feat.category].filter(Boolean).join(" · ");
  return (
    <li className={Styles.feat}>
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>
          {feat.name}
          <small>{origin}</small>
          {missing ? <small className={Styles.warning}>⚠ Nesplňuješ: {missing}</small> : needs && <small>Prerequisite: {needs}</small>}
        </summary>
        {open && <FeatText feat={feat} />}
      </details>
      {has && <small>už máš</small>}
      {(!has || feat.repeatable) && (
        <button type="button" aria-label={`Přidat ${feat.name}`} onClick={() => onAdd({ name: feat.name, source: feat.source, ...(feat.level ? { level: feat.level } : {}) })}>
          Přidat
        </button>
      )}
    </li>
  );
}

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

function Search({ index, values, feats, onAdd, onBooks }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(null);
  const ticked = tickedBooks(values, index);
  // added ones stay in their place: the next one would slide under the mouse
  const [before] = useState(feats);
  const found = useMemo(() => foundFeats(index, values, before), [index, values, before]);
  const options = featOptions(index, ticked, search, category);
  const shown = CATEGORIES.filter((c) => index.feats.some((f) => f.category === c));
  const bookName = (code) => index.books.find((b) => b.code === code)?.name || code;
  const option = (f) => (
    <Option key={`${f.name}|${f.source}`} feat={f} values={values} feats={feats} bookName={bookName} onAdd={onAdd} />
  );
  return (
    <>
      {found.length > 0 && (
        <>
          <h3>Našel jsem v textu</h3>
          <ul className={Styles.list}>{found.map(option)}</ul>
          <h3>Všechny featy</h3>
        </>
      )}
      <div className={`${Panels.row} ${Styles.search}`}>
        <input
          className={Panels.grow}
          type="search"
          placeholder="Hledat feat"
          aria-label="Hledat feat"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className={Panels.actions}>
        {[null, ...shown].map((c) => (
          <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>
            {c || "Vše"}
          </button>
        ))}
      </div>
      <ul className={Styles.list}>{options.feats.map(option)}</ul>
      {!options.feats.length && !options.hidden && <p className={Panels.note}>Nic neodpovídá hledání.</p>}
      {options.hidden > 0 && <p className={Panels.note}>Další {options.hidden} v nevybraných knihách.</p>}
      <div className={`${Panels.actions} ${Styles.search}`}>
        <button type="button" onClick={onBooks}>
          Knihy: {index.books.filter((b) => ticked.has(b.code)).length} vybráno
        </button>
      </div>
    </>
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
        <Search index={rules.index} {...p} />
      ) : (
        <RulesState rules={rules.index ? { state: "missing" } : rules} />
      )}
      <div className={Styles.search}>
        <Own own={own} setOwn={setOwn} onAdd={p.onAdd} />
      </div>
    </Panel>
  );
}
