import { useMemo, useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";
import Panel from "../ui/Panel.jsx";
import OwnCompanion from "./OwnCompanion.jsx";
import RulesState from "./RulesState.jsx";
import Statblock from "./Statblock.jsx";
import { tickedBooks } from "./books.js";
import { currentClasses } from "./classes.js";
import { challenges, creatureOptions, creatureTypes } from "./creatures.js";
import { statblockFor } from "./statblock.js";
import { useClassDetails } from "./useClassDetails.js";
import { useCreature, useCreatureList } from "./useCreatures.js";

function Preview({ line, values, details }) {
  const { creature, state, retry } = useCreature(line);
  if (creature) return <Statblock s={statblockFor(creature, { values, details })} />;
  if (state === "unknown") return <p className={Panels.note}>{line.name} není v datech pravidel.</p>;
  return <RulesState rules={{ state, retry }} />;
}

function Option({ line, bookName, onAdd, ...preview }) {
  const [open, setOpen] = useState(false);
  const info = [bookName(line.source), line.type, line.cr && `CR ${line.cr}`, line.by, line.spell].filter(Boolean).join(" · ");
  return (
    <li className={Styles.feat}>
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>
          {line.name}
          <small>{info}</small>
        </summary>
        {open && <Preview line={line} {...preview} />}
      </details>
      <button type="button" aria-label={`Přidat ${line.name}`} onClick={() => onAdd({ name: line.name, source: line.source })}>
        Přidat
      </button>
    </li>
  );
}

function Search({ index, list, values, onAdd, onBooks }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [cr, setCr] = useState("");
  const picks = useMemo(() => currentClasses(values) || [], [values]);
  const { details } = useClassDetails(picks);
  const ticked = tickedBooks(values, index);
  const found = creatureOptions({ list, index, ticked, search, type, cr, picks, details });
  const bookName = (code) => index.books.find((b) => b.code === code)?.name || code;
  const groups = [
    ["Z tvého povolání", found.own],
    ["Familiáři", found.familiars],
    ["Všechny příšery", found.others],
  ].filter(([, lines]) => lines.length);
  return (
    <>
      <div className={`${Panels.actions} ${Styles.search}`}>
        <input
          className={Panels.grow}
          type="search"
          placeholder="Hledat příšeru nebo kouzlo"
          aria-label="Hledat příšeru nebo kouzlo"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select aria-label="Druh" className={Styles.pick} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">každý druh</option>
          {creatureTypes(list).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select aria-label="Nejvyšší CR" className={Styles.pick} value={cr} onChange={(e) => setCr(e.target.value)}>
          <option value="">každé CR</option>
          {challenges(list).map((n) => (
            <option key={n} value={n}>
              CR do {n}
            </option>
          ))}
        </select>
      </div>
      <div className={Styles.list}>
        {groups.map(([title, lines]) => (
          <section key={title}>
            <h3>{title}</h3>
            <ul>
              {lines.map((line) => (
                <Option key={`${line.name}|${line.source}`} line={line} values={values} details={details} bookName={bookName} onAdd={onAdd} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      {!groups.length && !found.hidden && <p className={Panels.note}>Nic neodpovídá hledání.</p>}
      {found.more > 0 && <p className={Panels.note}>Dalších {found.more}, upřesni hledání.</p>}
      {found.hidden > 0 && <p className={Panels.note}>Další {found.hidden} v nevybraných knihách.</p>}
      <div className={`${Panels.actions} ${Styles.search}`}>
        <button type="button" onClick={onBooks}>
          Knihy: {index.books.filter((b) => ticked.has(b.code)).length} vybráno
        </button>
      </div>
    </>
  );
}

// Adds companions from the rules data or the player's own. Stays open, so more can be added at once.
export default function CompanionPanel({ rules, values, companions, error, onAdd, onBooks, onClose }) {
  const creatures = useCreatureList();
  const [own, setOwn] = useState(false);
  const [dirty, setDirty] = useState(false);
  const closeOwn = () => {
    setOwn(false);
    setDirty(false);
  };
  const waiting = [rules, creatures].find((r) => r.state !== "ready");
  return (
    <Panel title="Přidat společníka" onClose={onClose} keepOpen={dirty}>
      {error && (
        <p role="alert" className={Panels.error}>
          {error}
        </p>
      )}
      {companions.length > 0 && <p className={Panels.note}>Máš: {companions.map((c) => c.label || c.name).join(", ")}</p>}
      {waiting ? <RulesState rules={waiting} /> : <Search index={rules.index} list={creatures.list} values={values} onAdd={onAdd} onBooks={onBooks} />}
      <div className={Styles.search}>
        {own ? (
          <OwnCompanion
            action="Přidat vlastního"
            onDirty={setDirty}
            onCancel={closeOwn}
            onSave={(companion) => {
              onAdd(companion);
              closeOwn();
            }}
          />
        ) : (
          <button type="button" onClick={() => setOwn(true)}>
            + Vlastní
          </button>
        )}
      </div>
    </Panel>
  );
}
