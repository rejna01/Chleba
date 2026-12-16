import { useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";
import Panel from "../ui/Panel.jsx";
import RulesState from "./RulesState.jsx";
import { bookContents, booksValue, creaturesOnly, tickedBooks, toggleBook } from "./books.js";
import { matches } from "./classes.js";

function Books({ index, values, editable, onSave }) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false); // the books with creatures only
  const ticked = tickedBooks(values, index);
  const shown = index.books.filter((b) => matches(b.name, search) || matches(b.code, search));
  const main = shown.filter((b) => !creaturesOnly(b));
  const others = shown.filter(creaturesOnly);
  const save = (next) => onSave("_books", booksValue(next, index));
  const all = (books) =>
    editable && (
      <>
        <button type="button" onClick={() => save(new Set([...ticked, ...books.map((b) => b.code)]))}>
          Vše
        </button>
        <button type="button" onClick={() => save([...ticked].filter((c) => !books.some((b) => b.code === c)))}>
          Nic
        </button>
      </>
    );
  const book = (b) => (
    <li key={b.code}>
      <label className={Styles.book}>
        <input type="checkbox" checked={ticked.has(b.code)} disabled={!editable} onChange={() => save(toggleBook(ticked, b.code))} />
        <span>
          {b.name || b.code}
          <small>{[b.year, bookContents(b)].filter(Boolean).join(" · ")}</small>
        </span>
      </label>
    </li>
  );
  return (
    <>
      <p className={Panels.note}>
        Z vybraných knih se nabízí povolání, podtřídy, featy a příšery. Co už postava má, zůstane, i když knihu
        odškrtneš.
      </p>
      <p>
        Vybráno {index.books.filter((b) => ticked.has(b.code)).length} z {index.books.length}
      </p>
      <div className={Panels.actions}>
        <input
          className={Panels.grow}
          type="search"
          placeholder="Hledat knihu"
          aria-label="Hledat knihu"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {all(main)}
        {editable && (
          <button type="button" onClick={() => onSave("_books", "")}>
            Výchozí
          </button>
        )}
      </div>
      <ul className={Styles.list}>
        {main.map(book)}
      </ul>
      {others.length > 0 && (
        // a search opens it: what it found could be inside
        <details className={Styles.part} open={open || Boolean(search.trim())}>
          <summary
            onClick={(e) => {
              e.preventDefault();
              setOpen(!open);
            }}
          >
            Jen příšery ({others.filter((b) => ticked.has(b.code)).length} z {others.length} vybráno)
          </summary>
          <div className={Panels.actions}>{all(others)}</div>
          <ul className={Styles.list}>{others.map(book)}</ul>
        </details>
      )}
      {!shown.length && <p className={Panels.note}>Žádná kniha neodpovídá hledání.</p>}
    </>
  );
}

// Which books this character's classes, subclasses and feats come from. Saved at once.
export default function BooksPanel({ rules, onClose, ...p }) {
  return (
    <Panel title="Knihy" onClose={onClose}>
      {rules.index ? <Books index={rules.index} {...p} /> : <RulesState rules={rules} />}
    </Panel>
  );
}
