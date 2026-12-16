import {
  CONDITIONS, EXHAUSTION, MAX_EXHAUSTION, addCondition, concentrate, endConcentration, exhaustionEffects,
  readConcentration, readConditions, readExhaustion, removeCondition, setExhaustion,
} from "./conditions.js";
import PickOrType from "./PickOrType.jsx";

// The same controls for the boxes on the sheet and for the window from the cheat sheet. Without
// `onState` they only show the state. Changes are functions of the stored values, so two quick
// clicks count twice.

const moveExhaustion = (by) => (values) => setExhaustion(readExhaustion(values) + by)(values);

export function ConditionsControls({ values, old2014, onState, onText }) {
  const conditions = readConditions(values);
  const level = readExhaustion(values);
  const free = CONDITIONS.filter((n) => !conditions.some((c) => c.n === n));
  return (
    <>
      <div className="sheet-chips">
        {!conditions.length && <span className="sheet-feature-info">Žádné.</span>}
        {conditions.map((c, i) => (
          <span key={`${c.n}${i}`} className="sheet-chip">
            <button type="button" disabled={!onText} onClick={() => onText(c.n)}>
              {c.n}
              {c.t && <small> {c.t}</small>}
            </button>
            {onState && !c.w && (
              <button type="button" aria-label={`Odebrat ${c.n}`} title="Odebrat" onClick={() => onState(removeCondition(c.n))}>
                ×
              </button>
            )}
          </span>
        ))}
        {onState && (
          <PickOrType open="+ Condition" label="Condition" options={free} ownLabel="Vlastní název…" confirm="Přidat" onPick={(n) => onState(addCondition(n))} />
        )}
      </div>
      <div className="sheet-exhaustion">
        <button type="button" className="sheet-link" disabled={!onText} onClick={() => onText(EXHAUSTION)}>
          Exhaustion
        </button>
        {onState && (
          <button type="button" className="sheet-mini" aria-label="Ubrat Exhaustion" disabled={level === 0} onClick={() => onState(moveExhaustion(-1))}>
            −
          </button>
        )}
        <b>{level}</b>
        {onState && (
          <button type="button" className="sheet-mini" aria-label="Přidat Exhaustion" disabled={level === MAX_EXHAUSTION} onClick={() => onState(moveExhaustion(1))}>
            +
          </button>
        )}
        <small>{exhaustionEffects(level, old2014).join(" · ")}</small>
      </div>
    </>
  );
}

export function ConcentrationControls({ values, spells, onState }) {
  const { on, spell } = readConcentration(values);
  return (
    <div className="sheet-chips">
      {on ? <strong>◉ {spell || "Koncentrace"}</strong> : <span className="sheet-feature-info">Nic nedržíš.</span>}
      {on && onState && (
        <button type="button" className="sheet-add" onClick={() => onState(endConcentration())}>
          Ukončit
        </button>
      )}
      {onState && (
        <PickOrType
          open={on ? "Změnit" : "+ Concentration"}
          label="Kouzlo"
          options={spells.filter((s) => !on || s !== spell)}
          ownLabel="Jiné kouzlo…"
          confirm="Soustředit se"
          note={on && `Nahradí ${spell || "to, co držíš"}.`}
          onPick={(s) => onState(concentrate(s))}
        />
      )}
    </div>
  );
}
