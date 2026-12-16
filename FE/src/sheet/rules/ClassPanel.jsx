import { useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";
import Panel from "../ui/Panel.jsx";
import RulesState from "./RulesState.jsx";
import { tickedBooks } from "./books.js";
import {
  MAX_LEVEL,
  classOptions,
  currentClasses,
  pickSaves,
  saveAll,
  startLevel,
  subclassOptions,
  suggestClass,
} from "./classes.js";

const LABELS = { classAndLevel: "Povolání a level", level: "Level (samostatně)", subclass: "Podtřída" };

// "Player's Handbook (2024)" already says the edition
const origin = (book, edition) => (edition && !book.includes(edition) ? `${book} · ${edition}` : book);

// The list of classes or subclasses to choose from, out of the ticked books.
function Choice({ label, note, options, hidden, bookName, search, onSearch, onPick, onNone, onCancel, onBooks }) {
  return (
    <div className={Styles.choice}>
      <div className={Panels.row}>
        <input
          className={Panels.grow}
          type="search"
          placeholder={label}
          aria-label={label}
          autoFocus
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Zrušit
          </button>
        )}
      </div>
      {note && <p className={Panels.note}>{note}</p>}
      <ul className={Styles.list}>
        {onNone && (
          <li>
            <button type="button" className={Styles.option} onClick={onNone}>
              Bez podtřídy
            </button>
          </li>
        )}
        {options.map((o) => (
          <li key={`${o.name}|${o.source}`}>
            <button type="button" className={Styles.option} onClick={() => onPick(o)}>
              {o.name}
              <small>{origin(bookName(o.source), o.edition)}</small>
            </button>
          </li>
        ))}
      </ul>
      {!options.length && !hidden && <p className={Panels.note}>Nic neodpovídá hledání.</p>}
      {hidden > 0 && (
        <p className={Panels.note}>
          Další {hidden} v nevybraných knihách.{" "}
          <button type="button" onClick={onBooks}>
            Vybrat knihy
          </button>
        </p>
      )}
    </div>
  );
}

function Classes({ index, values, editable, onStore, onBooks, onClose, edited, setEdited }) {
  const [choosing, setChoosing] = useState(null); // { at, what: "class" | "subclass" }
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const ticked = tickedBooks(values, index);
  const current = currentClasses(values);
  const suggestion = editable ? suggestClass(values, index) : null;
  const list = edited || current || (suggestion ? [suggestion] : []);
  const total = list.reduce((n, c) => n + (c.level || 0), 0);
  const levelsOk = list.every((c) => Number.isInteger(c.level) && c.level >= 1) && total <= MAX_LEVEL;
  const saves = levelsOk ? pickSaves(values, list) : {};
  const changes = Object.entries(saves).filter(([id]) => id in LABELS);

  const bookName = (code) => index.books.find((b) => b.code === code)?.name || code;
  const entry = (c) => index.classes.find((x) => x.name === c.name && x.source === c.source);
  const change = (i, part) => setEdited(list.map((c, j) => (j === i ? { ...c, ...part } : c)));
  const choose = (what) => {
    setSearch("");
    setChoosing(what);
  };

  const at = choosing || (editable && !list.length ? { at: 0, what: "class" } : null);
  const chosen = at && list[at.at];
  const pickClass = (o) => {
    const level = chosen?.level || startLevel(values, o.name, list);
    const next = { name: o.name, source: o.source, sub: null, subSource: null, level };
    setEdited(chosen ? list.map((c, j) => (j === at.at ? next : c)) : [...list, next]);
    choose({ at: at.at, what: "subclass" });
  };
  const pickSubclass = (o) => {
    change(at.at, { sub: o?.name ?? null, subSource: o?.source ?? null });
    choose(null);
  };

  let choice = null;
  if (at?.what === "class") {
    const o = classOptions(index, ticked, search);
    choice = { label: "Hledat povolání", options: o.classes, hidden: o.hidden, onPick: pickClass };
  } else if (at && chosen && entry(chosen)) {
    const cls = entry(chosen);
    const o = subclassOptions(cls, ticked, search);
    choice = {
      label: `Hledat podtřídu pro ${chosen.name}`,
      note: cls.subclassLevel > chosen.level ? `Podtřída je od levelu ${cls.subclassLevel}.` : null,
      options: o.subclasses,
      hidden: o.hidden,
      onPick: pickSubclass,
      onNone: () => pickSubclass(null),
    };
  }

  return (
    <>
      {!edited && suggestion && <p className={Panels.note}>Našel jsem v textu. Zkontroluj to a ulož:</p>}
      {!editable && !list.length && <p className={Panels.note}>Povolání není vybrané.</p>}
      {!current && !suggestion && values.classAndLevel?.trim() && (
        <p className={Panels.note}>V deníku je teď: {values.classAndLevel}</p>
      )}
      <ul className={Panels.views}>
        {list.map((c, i) => (
          <li key={i} className={Panels.view}>
            <div className={Panels.row}>
              <span className={Panels.grow}>
                <b>{c.name}</b>
                <small>{origin(bookName(c.source), entry(c)?.edition)}</small>
              </span>
              <label className={Styles.level}>
                Level{" "}
                <input
                  type="number"
                  min="1"
                  max={MAX_LEVEL}
                  value={c.level ?? ""}
                  readOnly={!editable}
                  onChange={(e) => change(i, { level: e.target.value === "" ? null : Number(e.target.value) })}
                />
              </label>
            </div>
            <p className={Styles.sub}>
              {c.sub ? (
                <>
                  {c.sub}
                  <small>{bookName(c.subSource)}</small>
                </>
              ) : (
                "Bez podtřídy"
              )}
            </p>
            {editable && (
              <div className={Panels.actions}>
                <button type="button" onClick={() => choose({ at: i, what: "class" })}>
                  Změnit povolání
                </button>
                {entry(c) && (
                  <button type="button" onClick={() => choose({ at: i, what: "subclass" })}>
                    {c.sub ? "Změnit podtřídu" : "Vybrat podtřídu"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEdited(list.filter((_, j) => j !== i));
                    choose(null);
                  }}
                >
                  Odebrat
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {choice && (
        <Choice
          key={`${at.at}:${at.what}`}
          {...choice}
          bookName={bookName}
          search={search}
          onSearch={setSearch}
          onCancel={choosing ? () => choose(null) : null}
          onBooks={onBooks}
        />
      )}

      <div className={Panels.actions}>
        {editable && list.length > 0 && !choice && total < MAX_LEVEL && (
          <button type="button" onClick={() => choose({ at: list.length, what: "class" })}>
            + Další povolání
          </button>
        )}
        <button type="button" onClick={onBooks}>
          Knihy: {index.books.filter((b) => ticked.has(b.code)).length} vybráno
        </button>
      </div>

      {failed && (
        <p role="alert" className={Panels.error}>
          Uložit se nepodařilo. Zkus to znovu.
        </p>
      )}
      {editable && !levelsOk && (
        <p role="alert" className={Panels.error}>
          Level musí být od 1 a dohromady nejvýš {MAX_LEVEL}.
        </p>
      )}
      {editable && changes.length > 0 && (
        <div className={Styles.changes}>
          <b>Změní se v deníku:</b>
          {changes.map(([id, v]) => (
            <div key={id}>
              {LABELS[id]}: {values[id] || "prázdné"} → {v || "prázdné"}
            </div>
          ))}
        </div>
      )}
      {editable && (
        <div className={Panels.confirm}>
          <button
            type="button"
            className={Panels.main}
            disabled={saving || !Object.keys(saves).length}
            onClick={async () => {
              setEdited(list); // what is being saved stays shown, also if saving stops halfway
              setSaving(true);
              setFailed(false);
              const ok = await saveAll(saves, onStore);
              setSaving(false);
              if (ok) onClose();
              else setFailed(true);
            }}
          >
            {saving ? "Ukládám…" : "Uložit"}
          </button>
        </div>
      )}
    </>
  );
}

// Picks the character's classes from the rules data. Nothing is stored before "Uložit".
export default function ClassPanel({ rules, onClose, ...p }) {
  const [edited, setEdited] = useState(null); // the changed list, null until something changes
  return (
    <Panel title="Povolání" onClose={onClose} keepOpen={Boolean(edited)}>
      {rules.index ? (
        <Classes index={rules.index} onClose={onClose} edited={edited} setEdited={setEdited} {...p} />
      ) : (
        <RulesState rules={rules} />
      )}
    </Panel>
  );
}
