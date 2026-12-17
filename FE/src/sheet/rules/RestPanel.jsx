import { useRef, useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";
import Panel from "../ui/Panel.jsx";
import ChangeLine from "./ChangeLine.jsx";
import RulesState from "./RulesState.jsx";
import { readForms } from "../forms/stored.js";
import { diceMeaning } from "./hitDice.js";
import { RESTED, chosenLines, restDice, restPlan } from "./rest.js";
import { changedLabels, readRest, rememberDice, restChange, restDone, restLabel, undoRest } from "./rests.js";

const MOST_DICE = 20;
const AGAIN = "Zkontroluj to a potvrď znovu.";
const day = (at) => new Date(at).toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric" });
const readable = (field) => !field.startsWith("_") || field === "_hpMaxMod";
const names = (list) => [...new Set(list.map(({ field }) => restLabel(field)))];

// What "10/10" means, asked once; later it can be changed.
function Meaning({ text, meaning, onChange }) {
  const [asking, setAsking] = useState(false);
  const n = text.split("/")[0].trim();
  if (meaning && !asking)
    return (
      <p className={Panels.actions}>
        {text} = {meaning === "left" ? "zbývá" : "použito"} {n}{" "}
        <button type="button" onClick={() => setAsking(true)}>
          Změnit
        </button>
      </p>
    );
  const pick = (next) => () => {
    setAsking(false);
    onChange(next);
  };
  return (
    <div className={Panels.actions}>
      <b>Hit Dice: co znamená {text}?</b>
      <button type="button" aria-pressed={meaning === "left"} onClick={pick("left")}>
        zbývá {n}
      </button>
      <button type="button" aria-pressed={meaning === "used"} onClick={pick("used")}>
        použito {n}
      </button>
    </div>
  );
}

function Dice({ rows, left, con, gain, rolled, onRolled, onCount, onRoll }) {
  const used = rows.reduce((sum, r) => sum + r.count, 0);
  const average = rows.every((r) => r.die);
  return (
    <>
      {rows.map((r) => {
        const name = r.die ? `d${r.die}` : "kostek";
        return (
          <div key={name} className={Panels.actions}>
            <button type="button" aria-label={`Méně ${name}`} disabled={!r.count} onClick={() => onCount(r, r.count - 1)}>
              −
            </button>
            <b>
              {r.die ? `${r.count} × ${name}` : `Kostky: ${r.count}`}
            </b>
            <button type="button" aria-label={`Více ${name}`} disabled={r.count >= r.most} onClick={() => onCount(r, r.count + 1)}>
              +
            </button>
            {rolled && r.count > 0 && (
              <label>
                součet{" "}
                <input className={Styles.roll} inputMode="numeric" aria-label={`Součet hodů ${name}`} value={r.text} onChange={(e) => onRoll(r, e.target.value)} />
              </label>
            )}
          </div>
        );
      })}
      {average && (
        <div className={Panels.actions}>
          <label>
            <input type="radio" name="dice" checked={!rolled} onChange={() => onRolled(false)} /> průměr
          </label>
          <label>
            <input type="radio" name="dice" checked={rolled} onChange={() => onRolled(true)} /> hod
          </label>
        </div>
      )}
      <small>
        {left !== null && `Zbývá ${Math.max(0, left - used)}. `}
        {con === null ? "Doplň Constitution, počítám bez ní." : `${con < 0 ? "−" : "+"} ${Math.abs(con)} Con za kostku.`}
        {used > 0 && ` Získáš ${gain} HP.`}
      </small>
    </>
  );
}

// Takes the last rest back, after showing what returns and what stays.
function Undo({ values, onState }) {
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const busy = useRef(false);
  const plan = undoRest(values);
  if (!plan) return null;
  const { entry, back, stays } = plan;
  const undo = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    const r = await onState(plan.change);
    busy.current = false;
    setSaving(false);
    const undone = r.ok && !restDone({ ...r.from, ...r.stored }, entry.at);
    if (undone) setAsking(false);
    setProblem(r.ok && !undone ? `Mezitím se něco změnilo. ${AGAIN}` : "");
  };
  const list = (title, fields) =>
    fields.length > 0 && (
      <div className={Styles.changes}>
        <b>{title}</b>
        {fields
          .filter(({ field }) => readable(field) && !field.startsWith("deathSaves"))
          .map(({ field, from, to }) => (
            <div key={field}>
              {restLabel(field)}: {from.trim() || "prázdné"}
              {fields === back && ` → ${to.trim() || "prázdné"}`}
            </div>
          ))}
        {names(fields.filter(({ field }) => !readable(field) || field.startsWith("deathSaves"))).map((name) => (
          <div key={name}>{name}</div>
        ))}
      </div>
    );
  return (
    <div className={Styles.undo} inert={saving}>
      <div className={Panels.actions}>
        <span className={Panels.grow}>
          Poslední: {RESTED[entry.kind]}, {day(entry.at)}
        </span>
        {!asking && (
          <button type="button" onClick={() => setAsking(true)}>
            Vrátit
          </button>
        )}
      </div>
      {asking && (
        <>
          {list("Vrátí se:", back)}
          {list("Zůstane, protože se to od té doby změnilo:", stays)}
          <div role="alert" className={Panels.confirm}>
            Opravdu vrátit?
            <button type="button" onClick={undo}>
              Ano
            </button>
            <button type="button" onClick={() => setAsking(false)}>
              Ne
            </button>
          </div>
        </>
      )}
      {problem && (
        <p role="alert" className={Panels.error}>
          {problem}
        </p>
      )}
    </div>
  );
}

// the dice to spend, with what the player chose so far
function diceRows({ kinds, left, total }, { counts, rolls, rolled }) {
  let free = left ?? total ?? MOST_DICE;
  return (kinds.length ? kinds : [{ die: null, count: free }]).map(({ die, count }) => {
    const n = Math.min(counts[die] || 0, count, free);
    free -= n;
    const text = rolls[die] ?? "";
    const roll = /^\d{1,3}$/.test(text.trim()) ? Number(text) : null;
    const typed = rolled || !die;
    const wrong = typed && n > 0 && (roll === null || roll < n || roll > n * (die || 12));
    return { die, count: n, text, max: count, roll: typed ? (wrong ? (die ? null : 0) : roll) : null, wrong };
  }).map((r) => ({ ...r, most: Math.min(r.max, r.count + free) }));
}

// What the rest changes, to tick and correct. Nothing is stored before the player confirms.
function Rest({ kind, values, automatic, companions, at, onState, onRested, onTouched }) {
  const [own, setOwn] = useState({}); // what the player changed on the lines: { key: { before, ticked, after } }
  const [chosen, setChosen] = useState({ counts: {}, rolls: {}, rolled: false });
  const [halfOwn, setHalf] = useState(null);
  const [meaningOwn, setMeaning] = useState(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const busy = useRef(false);

  const { picks, details } = automatic.turn;
  const { old2014, resources } = automatic;
  const { rules, picked } = resources;
  const meaning = meaningOwn ?? readRest(values).dice;
  const half = halfOwn ?? old2014;
  const p = { kind, values, picks, details, old2014, dice: meaning };
  const dice = restDice(p);
  const rows = kind === "short" ? diceRows(dice, chosen) : [];
  const spent = rows.filter((r) => r.count).map(({ die, count, roll }) => ({ die, count, roll }));

  // a change counts only for the value it was made on: the DM may change HP meanwhile
  const ownOf = (key, before) => (own[key]?.before === before ? own[key] : {});
  const plan = restPlan({
    ...p, spent, half, resources: resources.list, companions, clearMod: ownOf("_hpMaxMod", String(values._hpMaxMod ?? "").trim()).ticked,
  });
  const lines = chosenLines(plan, own);
  const change = (line, part) => {
    setOwn((o) => ({ ...o, [line.key]: { ...ownOf(line.key, line.before), ...part, before: line.before } }));
    onTouched();
  };
  // other dice make other numbers; what not to change stays
  const choose = (set) => (next) => {
    set(next);
    setOwn((o) => Object.fromEntries(Object.entries(o).map(([key, { before, ticked }]) => [key, { before, ticked }])));
    setProblem("");
    onTouched();
  };
  const explain = (next) => {
    choose(setMeaning)(next);
    onState(rememberDice(next));
  };
  const chooseDice = choose((part) => setChosen((c) => ({ ...c, ...part })));

  const toStore = lines.filter((l) => l.ticked && (!l.field || l.after.trim() !== l.before)).map((l) => (l.field ? { ...l, after: l.after.trim() } : l));
  const wrong = rows.find((r) => r.wrong);
  const emptied = lines.find((l) => l.ticked && l.editable && !l.after.trim()); // empty HP would mean full
  const unknown = rules.state === "ready" && picks.some((_, i) => !details[i] || typeof details[i] !== "object");
  const missing =
    (plan.ask !== null && "Nejdřív řekni, co znamenají Hit Dice.") ||
    (wrong && `Napiš součet hodů od ${wrong.count} do ${wrong.count * (wrong.die || 12)}.`) ||
    (emptied && `Napiš ${emptied.label}, nebo řádek odškrtni.`) ||
    (rules.state === "loading" && "Načítám schopnosti povolání…");

  const diceLine = toStore.find((l) => l.key === "hitDice");
  const nextMeaning = diceLine ? diceMeaning(diceLine.before, diceLine.after, meaning) : meaning;
  const save = async () => {
    if (busy.current) return; // a second click before the answer
    busy.current = true;
    setSaving(true);
    setProblem("");
    const r = await onState(restChange(values, toStore, { at, kind, dice: nextMeaning }));
    busy.current = false;
    setSaving(false);
    if (!r.ok) return; // said by `error`
    const after = { ...r.from, ...r.stored };
    if (restDone(after, at)) return onRested();
    const changed = changedLabels(values, after, toStore);
    setProblem(`Mezitím se změnilo${changed.length ? `: ${changed.join(", ")}` : " něco v deníku"}. ${AGAIN}`);
  };

  const { form } = dice.read ?? {};
  const meaningLine = plan.ask !== null || form === "pair" || form === "number";
  return (
    <div inert={saving}>
      {plan.zero && <p className={Styles.warning}>S 0 HP se odpočívat nedá.</p>}
      {meaningLine && <Meaning text={String(values.hitDice).trim()} meaning={meaning} onChange={explain} />}
      {kind === "short" && plan.ask === null && (
        <fieldset className={Styles.part}>
          <legend>Hit Dice</legend>
          <Dice
            rows={rows}
            left={dice.left}
            con={dice.con}
            gain={plan.gain}
            rolled={chosen.rolled || rows.some((r) => !r.die)}
            onRolled={(rolled) => chooseDice({ rolled })}
            onCount={(r, n) => chooseDice({ counts: { ...chosen.counts, [r.die]: n } })}
            onRoll={(r, text) => chooseDice({ rolls: { ...chosen.rolls, [r.die]: text } })}
          />
        </fieldset>
      )}
      {kind === "long" && form && plan.ask === null && (
        <div className={Panels.actions}>
          Hit Dice zpět:
          {[[false, "všechny"], [true, "polovina"]].map(([value, label]) => (
            <label key={label}>
              <input type="radio" name="half" checked={half === value} onChange={() => choose(setHalf)(value)} /> {label}
            </label>
          ))}
        </div>
      )}
      {!picked && (
        <p className={Panels.note}>Bez vybraného povolání neznám jeho schopnosti{kind === "short" && " ani Pact sloty"}, uprav si je ručně.</p>
      )}
      {picked && (rules.state !== "ready" || unknown) && (
        <>
          {!unknown && <RulesState rules={rules} />}
          {rules.state !== "loading" && (
            <p className={Panels.note}>Schopnosti povolání{kind === "short" && " a Pact sloty"} teď neznám, uprav si je ručně.</p>
          )}
        </>
      )}
      <h3>Změní se</h3>
      {lines.length ? (
        <ul className={Styles.lines}>
          {lines.map((l) => (
            <ChangeLine key={l.key} line={l} onTick={(ticked) => change(l, { ticked })} onEdit={(after) => change(l, { after })} />
          ))}
        </ul>
      ) : (
        <p className={Panels.note}>Nic k obnovení.</p>
      )}
      {plan.stay.length > 0 && <p className={Panels.note}>Zůstává: {plan.stay.join(", ")}.</p>}
      {plan.reminders.length > 0 && <p className={Panels.note}>Nezapomeň: {plan.reminders.join(", ")}.</p>}
      {problem && (
        <p role="alert" className={Panels.error}>
          {problem}
        </p>
      )}
      <div className={Panels.confirm}>
        <button type="button" className={Panels.main} disabled={saving || Boolean(missing) || !toStore.length} onClick={save}>
          {saving ? "Ukládám…" : RESTED[kind]}
        </button>
        {missing && <span>{missing}</span>}
      </div>
    </div>
  );
}

// `onState(change)` as in useSheetState; `onRested` runs once the rest is stored.
export default function RestPanel({ kind, values, automatic, companions, druid, error, reminder, onState, onRested, onForms, onClose }) {
  const [touched, setTouched] = useState(false);
  // one for all tries: a repeated rest whose answer got lost is the same one
  const [at] = useState(() => new Date().toISOString());
  const done = restDone(values, at);
  const swap = kind === "long" && druid && !druid.old2014 && readForms(values._wildShape).known.length > 0;
  const rested = () => {
    onRested();
    setTouched(false);
    if (!swap) onClose();
  };
  return (
    <Panel title={RESTED[kind]} onClose={onClose} keepOpen={touched && !done}>
      {!done && error}
      {reminder}
      {done ? (
        <>
          <p role="status">Hotovo.{swap && " Můžeš vyměnit jednu známou formu."}</p>
          {swap && (
            <div className={Panels.actions}>
              <button type="button" onClick={onForms}>
                Vyměnit známou formu
              </button>
            </div>
          )}
        </>
      ) : (
        <Rest {...{ kind, values, automatic, companions, at, onState }} onRested={rested} onTouched={() => setTouched(true)} />
      )}
      <Undo values={values} onState={onState} />
    </Panel>
  );
}
