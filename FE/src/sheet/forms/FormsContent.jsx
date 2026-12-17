import { useRef, useState } from "react";
import Styles from "./Forms.module.css";
import Entries from "../rules/Entries.jsx";
import RulesState from "../rules/RulesState.jsx";
import Statblock from "../rules/Statblock.jsx";
import { newId } from "../rules/newId.js";
import { fetchCreature, useCreature, useCreatureList } from "../rules/useCreatures.js";
import { readHp } from "../state/hp.js";
import { formInfo, limitText, unfit, usesOf } from "./druid.js";
import { addForms, leaveForm, removeForm, takeForm } from "./forms.js";
import { formStatblock, numbersOf } from "./formStatblock.js";
import { readForms, sameForm } from "./stored.js";

export function FormPreview({ line, values, druid }) {
  const { creature, state, retry } = useCreature(line);
  if (creature) return <Statblock s={formStatblock(creature, { values, druid })} />;
  if (state === "unknown") return <p className={Styles.info}>{line.name} není v datech pravidel.</p>;
  return <RulesState rules={{ state, retry }} />;
}

// One form: its text unfolds, the buttons are beside it.
export function FormLine({ name, info, warning, children, buttons }) {
  const [open, setOpen] = useState(false);
  return (
    <li className={Styles.line}>
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>
          {name}
          {info && <small>{info}</small>}
          {warning && <small>⚠ {warning}</small>}
        </summary>
        {open && children()}
      </details>
      {buttons && <span className={Styles.buttons}>{buttons}</span>}
    </li>
  );
}

// What a beast form brings.
function beastText(druid, values) {
  const { temp } = readHp(values);
  const hours = `vydrží ${Math.floor(druid.level / 2)} h`;
  if (druid.old2014) return `Zvíře má vlastní HP, ${hours}.`;
  if (temp === null) return `Dá ti ${druid.temp} Temp HP, ale ta tvoje neumím přečíst: připiš si je v deníku. Forma ${hours}.`;
  return `Dá ti ${druid.temp} Temp HP${temp >= druid.temp ? ` (máš ${temp}, ta zůstanou)` : ""}, ${hours}.`;
}

const PAUSE_MS = 700; // the second click of a double click isn't a second form, however fast the first was stored

// Where the druid is now, what they can turn into, and the buttons for it. Used by the window and
// by the box on a page. `onState` is missing when nothing may be changed.
export default function FormsContent({ values, druid, resource, bookName, onState, onAdd, onTaken }) {
  const { known, form } = readForms(values._wildShape);
  const { list } = useCreatureList();
  const [said, setSaid] = useState("");
  const [working, setWorking] = useState(false);
  const busy = useRef(false); // a second click before the answer isn't a second form
  const left = resource ? resource.max - resource.used : Infinity;
  const lineOf = (f) => list?.find((c) => sameForm(c, f));

  const run = async (job) => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setSaid("");
    try {
      await job();
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };
  const take = (line, kind, free) =>
    run(async () => {
      let numbers = {};
      if (kind === "beast") {
        const creature = await fetchCreature(line);
        // one that isn't in the data any more can be taken, only without its numbers
        if (typeof creature === "string" && creature !== "unknown") return setSaid("Statblok se nepodařilo načíst, nic se nezměnilo. Zkus to znovu.");
        if (typeof creature === "object") numbers = numbersOf(formStatblock(creature, { values, druid }), druid);
      }
      const next = { id: newId(), kind, name: line.name, source: line.source, ...numbers };
      const uses = free || !resource ? null : { id: resource.id, max: resource.max, cost: usesOf(line, druid) };
      const r = await onState(takeForm(next, { temp: kind === "beast" ? druid.temp : 0, uses }));
      if (!r.ok) return undefined; // its message shows by itself
      if (readForms({ ...r.from, ...r.stored }._wildShape).form?.id !== next.id) return setSaid("Na tuhle formu už nezbývá dost použití.");
      onTaken?.(next);
      return new Promise((done) => setTimeout(done, PAUSE_MS));
    });

  const buttonsFor = (line, kind) => {
    if (!onState) return null;
    const cost = kind === "beast" ? usesOf(line, druid) : 1;
    const enough = left >= cost;
    const now = form && form.name === line.name && form.source === line.source;
    return (
      <>
        <button type="button" className="sheet-add" disabled={working || !enough} onClick={() => take(line, kind)} aria-label={`Proměnit se: ${line.name}`}>
          {now ? "Znovu" : "Proměnit se"}
        </button>
        {!enough && (
          <button type="button" className="sheet-add" disabled={working} title="Bez použití Wild Shape" onClick={() => take(line, kind, true)} aria-label={`Přesto: ${line.name}`}>
            Přesto
          </button>
        )}
      </>
    );
  };

  const recommended = known.length ? [] : druid.recommended.map(lineOf).filter((l) => l && !unfit(l, druid));
  return (
    <div className={Styles.forms}>
      {form && (
        <p className={Styles.now}>
          <span>
            Teď: <b>{form.name}</b>
          </span>
          {onState && (
            <button type="button" className="sheet-add" disabled={working} onClick={() => run(() => onState(leaveForm()))}>
              {form.kind === "star" ? "Ukončit" : "Vrátit se"}
            </button>
          )}
        </p>
      )}
      {resource && (
        <p className={Styles.info}>{left === Infinity ? "Použití bez omezení" : left ? `Zbývá ${left} z ${resource.max} použití` : "Nezbývá žádné použití"}</p>
      )}
      {said && <p role="alert">⚠ {said}</p>}
      {druid.stars.length > 0 && (
        <>
          <h4>Starry Form</h4>
          <ul>
            {druid.stars.map((star) => (
              <FormLine key={star.name} name={star.name} buttons={buttonsFor({ name: star.name }, "star")}>
                {() => <Entries entries={star.entries} />}
              </FormLine>
            ))}
          </ul>
        </>
      )}
      <h4>
        Známé formy{druid.known ? ` ${known.length} / ${druid.known}` : ""} <small>{limitText(druid)}</small>
      </h4>
      <p className={Styles.info}>{beastText(druid, values)}</p>
      {druid.known && known.length > druid.known ? <p className={Styles.info}>⚠ Máš víc forem, než smíš znát.</p> : null}
      <ul>
        {known.map((f) => {
          const line = lineOf(f);
          return (
            <FormLine
              key={`${f.name}|${f.source}`}
              name={f.name}
              info={formInfo(line || f, bookName)}
              warning={line ? unfit(line, druid) : null}
              buttons={
                <>
                  {buttonsFor(line || f, "beast")}
                  {onState && (
                    <button type="button" className="sheet-mini" title="Odebrat ze známých forem" aria-label={`Odebrat ${f.name}`} disabled={working} onClick={() => run(() => onState(removeForm(f)))}>
                      ✕
                    </button>
                  )}
                </>
              }
            >
              {() => <FormPreview line={f} values={values} druid={druid} />}
            </FormLine>
          );
        })}
      </ul>
      {!known.length && <p className={Styles.info}>Zatím žádné.</p>}
      {onState && recommended.length > 0 && (
        <p className={Styles.info}>
          Pravidla doporučují: {recommended.map((l) => l.name).join(", ")}.{" "}
          <button type="button" className="sheet-add" disabled={working} onClick={() => run(() => onState(addForms(recommended)))}>
            Přidat všechny
          </button>
        </p>
      )}
      {onState && onAdd && (
        <button type="button" className="sheet-add" onClick={onAdd}>
          + Přidat formu
        </button>
      )}
    </div>
  );
}
