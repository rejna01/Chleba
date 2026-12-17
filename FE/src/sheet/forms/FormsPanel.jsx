import { useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Rules from "../rules/Rules.module.css";
import Styles from "./Forms.module.css";
import Panel from "../ui/Panel.jsx";
import RulesState from "../rules/RulesState.jsx";
import { tickedBooks } from "../rules/books.js";
import { useCreatureList } from "../rules/useCreatures.js";
import { formInfo, formOptions } from "./druid.js";
import { addForms } from "./forms.js";
import FormsContent, { FormLine, FormPreview } from "./FormsContent.jsx";
import { readForms } from "./stored.js";

function Search({ index, list, values, druid, bookName, onState, onBooks }) {
  const [search, setSearch] = useState("");
  const [fitting, setFitting] = useState(true);
  const ticked = tickedBooks(values, index);
  const { known } = readForms(values._wildShape);
  const found = formOptions({ list, druid, ticked, known, search, all: !fitting });
  return (
    <section className={Rules.part}>
      <div className={Panels.actions}>
        <input
          className={Panels.grow}
          type="search"
          placeholder="Hledat zvíře"
          aria-label="Hledat zvíře"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label>
          <input type="checkbox" checked={fitting} onChange={(e) => setFitting(e.target.checked)} /> jen co smíš
        </label>
      </div>
      <ul className={`${Styles.forms} ${Styles.found}`}>
        {found.lines.map((line) => (
          <FormLine
            key={`${line.name}|${line.source}`}
            name={line.name}
            info={formInfo(line, bookName)}
            warning={line.why}
            buttons={
              <button type="button" className="sheet-add" aria-label={`Přidat ${line.name}`} onClick={() => onState(addForms([line]))}>
                Přidat
              </button>
            }
          >
            {() => <FormPreview line={line} values={values} druid={druid} />}
          </FormLine>
        ))}
      </ul>
      {!found.lines.length && !found.hidden && <p className={Panels.note}>Nic neodpovídá hledání.</p>}
      {found.more > 0 && <p className={Panels.note}>Dalších {found.more}, upřesni hledání.</p>}
      {found.hidden > 0 && <p className={Panels.note}>Další {found.hidden} v nevybraných knihách.</p>}
      <div className={Panels.actions}>
        <button type="button" onClick={onBooks}>
          Knihy: {index.books.filter((b) => ticked.has(b.code)).length} vybráno
        </button>
      </div>
    </section>
  );
}

// The druid's forms: taking one, and choosing the known ones.
export default function FormsPanel({ rules, error, reminder, onBooks, onClose, ...forms }) {
  const creatures = useCreatureList();
  const [adding, setAdding] = useState(false);
  const { druid, onState } = forms;
  const waiting = [rules, creatures].find((r) => r.state !== "ready");
  const bookName = (code) => rules.index?.books.find((b) => b.code === code)?.name || code;
  return (
    <Panel title="Wild Shape" onClose={onClose}>
      {error}
      {reminder}
      {druid ? (
        <FormsContent {...forms} bookName={bookName} onAdd={adding ? undefined : () => setAdding(true)} />
      ) : (
        <p className={Panels.note}>Wild Shape má Druid od levelu 2. Vyber ho v okně Povolání.</p>
      )}
      {druid &&
        adding &&
        onState &&
        (waiting ? (
          <RulesState rules={waiting} />
        ) : (
          <Search index={rules.index} list={creatures.list} values={forms.values} druid={druid} bookName={bookName} onState={onState} onBooks={onBooks} />
        ))}
    </Panel>
  );
}
