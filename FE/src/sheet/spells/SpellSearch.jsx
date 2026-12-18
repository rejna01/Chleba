import { useEffect, useRef, useState } from "react";
import Panel from "../ui/Panel.jsx";
import Panels from "../ViewsPanel.module.css";
import Rules from "../rules/Rules.module.css";
import Styles from "./Spells.module.css";
import RulesState from "../rules/RulesState.jsx";
import { tickedBooks } from "../rules/books.js";
import { levelText, SCHOOLS, spellDetails } from "./details.js";
import { addSpell, hasSpell } from "./rows.js";
import { spellClasses, spellLines } from "./search.js";
import SpellText, { SpellFacts } from "./SpellText.jsx";

const LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const MINE = "mine"; // the character's own classes

function Line({ spell, have, added, bookName, onAdd }) {
  const [open, setOpen] = useState(false);
  const { castingTime, range, concentration, ritual } = spellDetails(spell);
  const marks = [concentration && "C", ritual && "R"].filter(Boolean).join(" ");
  return (
    <li className={Styles.line}>
      <button type="button" className={Styles.name} aria-expanded={open} onClick={() => setOpen(!open)}>
        {spell.name}
        <small>{[castingTime, range, marks, bookName(spell.source)].filter(Boolean).join(" · ")}</small>
      </button>
      {have ? (
        <span className={Styles.have}>{added ? "přidáno" : "už máš"}</span>
      ) : (
        <button type="button" aria-label={`Přidat ${spell.name}`} title="Přidat" onClick={onAdd}>
          +
        </button>
      )}
      {open && (
        <div className={Styles.text}>
          <SpellFacts spell={spell} />
          <SpellText spell={spell} />
        </div>
      )}
    </li>
  );
}

const Select = ({ label, value, onChange, children }) => (
  <label>
    {label}
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {children}
    </select>
  </label>
);

// Finds spells and writes them into the rows of their level. Stays open, so more can be added at once.
// `start`: the level of the box it was opened from.
export default function SpellSearch({ start, spells, values, turn, old2014, rules, error, reminder, onState, onClose }) {
  const { lines, book, full } = spells;
  const { index } = rules;
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState(String(start));
  const [school, setSchool] = useState("");
  const [cls, setCls] = useState(MINE);
  const [everything, setEverything] = useState(false);
  const [added, setAdded] = useState(() => new Set());
  const sending = useRef(new Set()); // a second click before the answer adds nothing
  const first = useRef(null);
  // after the window around it has opened, which puts the focus on its "Zavřít"
  useEffect(() => queueMicrotask(() => first.current?.focus()), []);

  const ticked = index && full ? tickedBooks(values, index) : null;
  const bookName = (code) => index?.books.find((b) => b.code === code)?.name || code;
  const mine = spellClasses(turn.picks, turn.details);
  const inBooks = new Set(index?.classes.filter((c) => !ticked || ticked.has(c.source)).map((c) => c.name));
  const classes = [...new Set(lines.flatMap((s) => s.classes || []))].filter((c) => !index || inBooks.has(c)).sort();
  const asked = cls === MINE ? mine : cls ? [cls] : [];
  const found = spellLines({
    lines,
    old2014,
    ticked: everything ? null : ticked,
    classes: full ? asked : [],
    level: level === "" ? null : Number(level),
    school,
    search,
    have: (s) => hasSpell(values, s, book),
  });

  const add = async (spell) => {
    if (sending.current.has(spell.name)) return;
    sending.current.add(spell.name);
    const r = await onState(addSpell(spell, book));
    sending.current.delete(spell.name);
    if (r.ok) setAdded((names) => new Set(names).add(spell.name));
  };
  return (
    <Panel title="Přidat kouzlo" onClose={onClose}>
      {error}
      {reminder}
      <div className={Rules.search}>
        <input ref={first} className={Styles.search} type="search" placeholder="Hledat kouzlo" aria-label="Hledat kouzlo" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className={Styles.filters}>
        {full && (
          <Select label="Class" value={cls} onChange={setCls}>
            {mine.length > 0 && <option value={MINE}>{mine.join(" + ")}</option>}
            <option value={mine.length ? "" : MINE}>vše</option>
            {classes
              .filter((c) => mine.length !== 1 || c !== mine[0])
              .map((c) => (
                <option key={c}>{c}</option>
              ))}
          </Select>
        )}
        <Select label="Level" value={level} onChange={setLevel}>
          <option value="">vše</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {levelText(l)}
            </option>
          ))}
        </Select>
        <Select label="School" value={school} onChange={setSchool}>
          <option value="">vše</option>
          {Object.entries(SCHOOLS).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </Select>
      </div>
      {spells.state === "missing" && <p className={Panels.note}>Seznamy povolání a další knihy nejsou nahrané.</p>}
      {["loading", "failed"].includes(spells.state) && <RulesState rules={spells} />}
      <ul className={Rules.list}>
        {found.lines.map(({ spell, have }) => (
          <Line key={`${spell.name}|${spell.source}`} spell={spell} have={have} added={added.has(spell.name)} bookName={bookName} onAdd={() => add(spell)} />
        ))}
      </ul>
      {!found.lines.length && !found.hidden && <p className={Panels.note}>Nic neodpovídá hledání.</p>}
      {found.more > 0 && <p className={Panels.note}>A dalších {found.more}. Upřesni hledání.</p>}
      {found.hidden > 0 && (
        <p className={Panels.note}>
          Další {found.hidden} v nevybraných knihách.{" "}
          <button type="button" onClick={() => setEverything(true)}>
            Ukázat
          </button>
        </p>
      )}
    </Panel>
  );
}
