import { useMemo, useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";
import FeatText from "./FeatText.jsx";
import { tickedBooks } from "./books.js";
import { featOptions, foundFeats, hasSameName, needsText, unmet } from "./feats.js";

const CATEGORIES = ["Origin", "General", "Fighting Style", "Epic Boon", "Dragonmark", "Dark Gift"];

function Option({ feat, values, feats, bookName, action, onAdd }) {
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
        <button type="button" aria-label={`${action} ${feat.name}`} onClick={() => onAdd(feat)}>
          {action}
        </button>
      )}
    </li>
  );
}

// Searches the feats of the ticked books. `start`: the category shown first, `without`: a feat left out,
// `inText`: first the feats the player wrote somewhere.
export default function FeatChoice({ index, values, feats, action, start = null, without, inText = true, onAdd, onBooks }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(start);
  const ticked = tickedBooks(values, index);
  // added ones stay in their place: the next one would slide under the mouse
  const [before] = useState(feats);
  const found = useMemo(() => foundFeats(index, values, before), [index, values, before]);
  const { feats: matching, hidden } = featOptions(index, ticked, search, category);
  const options = matching.filter((f) => f.name !== without);
  const shown = CATEGORIES.filter((c) => index.feats.some((f) => f.category === c));
  const bookName = (code) => index.books.find((b) => b.code === code)?.name || code;
  const option = (f) => (
    <Option key={`${f.name}|${f.source}`} feat={f} values={values} feats={feats} bookName={bookName} action={action} onAdd={onAdd} />
  );
  return (
    <>
      {inText && found.length > 0 && (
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
      <ul className={Styles.list}>{options.map(option)}</ul>
      {!options.length && !hidden && <p className={Panels.note}>Nic neodpovídá hledání.</p>}
      {hidden > 0 && <p className={Panels.note}>Další {hidden} v nevybraných knihách.</p>}
      <div className={`${Panels.actions} ${Styles.search}`}>
        <button type="button" onClick={onBooks}>
          Knihy: {index.books.filter((b) => ticked.has(b.code)).length} vybráno
        </button>
      </div>
    </>
  );
}
