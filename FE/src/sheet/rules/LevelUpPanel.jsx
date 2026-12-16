import { useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Styles from "./Rules.module.css";
import Panel from "../ui/Panel.jsx";
import ClassChoice from "./ClassChoice.jsx";
import Entries from "./Entries.jsx";
import FeatChoice from "./FeatChoice.jsx";
import RulesState from "./RulesState.jsx";
import { ABILITIES } from "../abilities.js";
import { numberIn } from "../values.js";
import { tickedBooks } from "./books.js";
import { classOptions, currentClasses, subclassOptions } from "./classes.js";
import { LABELS, canLevelUp, choicesAt, levelUpPlan, nextPicks } from "./levelUp.js";
import { levelUpChanges, undoPlan } from "./levelUps.js";
import { newId } from "./newId.js";
import { useClassDetails } from "./useClassDetails.js";

const NOTHING = { sub: null, hp: "average", roll: "", increase: "later", two: false, first: "", second: "", feat: null, raises: "" };
const short = (ability) => ability.id.slice(0, 3);
const day = (at) => new Date(at).toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric" });

function AbilitySelect({ label, values, from, max = 20, not, extra, value, onChange }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{label}</option>
      {ABILITIES.filter((a) => (!from || from.includes(short(a))) && short(a) !== not).map((a) => {
        const score = numberIn(values[a.id], 30);
        return (
          <option key={a.id} value={short(a)} disabled={score === null || score >= max}>
            {LABELS[a.id]} {score ?? "(chybí)"}
          </option>
        );
      })}
      {extra && <option value="none">{extra}</option>}
    </select>
  );
}

// +2, +1/+1 or a feat; an Epic Boon is always a feat.
function Increase({ boon, choice, choose, values, leveled, feats, index, onBooks }) {
  const { feat } = choice;
  const kinds = [...(boon ? [] : [["scores", "Zvýšit ability"]]), ["feat", boon ? "Epic Boon" : "Feat"], ["later", "Později"]];
  return (
    <fieldset className={Styles.part}>
      <legend>{boon ? "Epic Boon" : "Ability Score Improvement"}</legend>
      <div className={Panels.actions}>
        {kinds.map(([kind, label]) => (
          <label key={kind}>
            <input type="radio" name="increase" checked={choice.increase === kind} onChange={() => choose({ increase: kind })} /> {label}
          </label>
        ))}
      </div>
      {choice.increase === "scores" && (
        <div className={Panels.actions}>
          <button type="button" aria-pressed={!choice.two} onClick={() => choose({ two: false, second: "" })}>
            +2
          </button>
          <button type="button" aria-pressed={choice.two} onClick={() => choose({ two: true })}>
            +1 a +1
          </button>
          <AbilitySelect label="Vyber ability" values={values} value={choice.first} not={choice.two ? choice.second : ""} onChange={(first) => choose({ first })} />
          {choice.two && (
            <AbilitySelect label="Vyber druhou" values={values} value={choice.second} not={choice.first} onChange={(second) => choose({ second })} />
          )}
        </div>
      )}
      {choice.increase === "feat" && feat && (
        <div className={Panels.actions}>
          <b>{feat.name}</b>
          {feat.gain && feat.gain.from.length > 1 && (
            <AbilitySelect
              label={`Kterou +${feat.gain.amount}?`}
              values={values}
              from={feat.gain.from}
              max={feat.gain.max}
              extra="Nezvyšovat"
              value={choice.raises}
              onChange={(raises) => choose({ raises })}
            />
          )}
          <button type="button" onClick={() => choose({ feat: null, raises: "" })}>
            Změnit feat
          </button>
        </div>
      )}
      {choice.increase === "feat" && !feat && (
        <FeatChoice
          index={index}
          values={leveled}
          feats={feats}
          action="Vybrat"
          start={boon ? "Epic Boon" : null}
          without="Ability Score Improvement"
          inText={false}
          onAdd={(f) => choose({ feat: { ...f, id: newId() }, raises: f.gain?.from.length === 1 ? f.gain.from[0] : "" })}
          onBooks={onBooks}
        />
      )}
    </fieldset>
  );
}

function Line({ line, onTick, onEdit }) {
  const { field, label, before, after, ticked, locked, editable, note } = line;
  return (
    <li className={Styles.line} data-off={!ticked || undefined}>
      <label>
        <input type="checkbox" checked={ticked} disabled={locked} onChange={(e) => onTick(field, e.target.checked)} /> {label}
      </label>
      <span className={Styles.change}>
        {before || "prázdné"} →{" "}
        {editable ? <input aria-label={`Nové: ${label}`} value={after} onChange={(e) => onEdit(field, e.target.value)} /> : <b>{after || "prázdné"}</b>}
      </span>
      {note && <small>{note}</small>}
    </li>
  );
}

// What goes up and everything that changes with it. Nothing is stored before "Level up".
function Up({ index, values, feats, notice, onSave, onBooks, onClose, setTouched }) {
  const picks = currentClasses(values);
  const [at, setAt] = useState(picks.length > 1 ? null : 0);
  const [newClass, setNewClass] = useState(null);
  const [choice, setChoice] = useState(NOTHING);
  const [own, setOwn] = useState({}); // what the player changed on the lines: { field: { before, ticked, after } }
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  // one for all tries: a repeated save whose answer got lost is the same one
  const [opened] = useState(() => new Date().toISOString());

  const added = newClass !== null;
  const ready = at !== null && (at < picks.length || added);
  const next = ready ? nextPicks(picks, { at, newClass, ...choice.sub }) : [];
  const now = useClassDetails(picks);
  const then = useClassDetails(next);
  const state = [now.state, then.state].find((s) => s !== "ready") || "ready";
  const retry = () => {
    now.retry();
    then.retry();
  };

  const choose = (part) => {
    setChoice((c) => ({ ...c, ...part }));
    // the numbers are other ones now, what not to change stays
    setOwn((o) => Object.fromEntries(Object.entries(o).map(([field, { before, ticked }]) => [field, { before, ticked }])));
    setProblem("");
    setTouched(true);
  };
  const goUp = (i) => {
    setAt(i);
    setNewClass(null);
    setSearch("");
    choose(NOTHING);
    setOwn({});
  };
  // a change counts only for the value it was made on: the DM may change HP meanwhile
  const ownOf = (field) => (own[field]?.before === String(values[field] ?? "") ? own[field] : {});
  const change = (field, part) => {
    setOwn((o) => ({ ...o, [field]: { ...ownOf(field), ...part, before: String(values[field] ?? "") } }));
    setTouched(true);
  };

  const ticked = tickedBooks(values, index);
  const bookName = (code) => index.books.find((b) => b.code === code)?.name || code;
  const tabs = (
    <div className={Panels.actions}>
      {picks.map((p, i) => (
        <button key={p.name} type="button" aria-pressed={at === i} onClick={() => goUp(i)}>
          {p.name} {p.level} → {p.level + 1}
        </button>
      ))}
      <button type="button" aria-pressed={at === picks.length} onClick={() => goUp(picks.length)}>
        {added ? `${newClass.name} 1` : "+ jiná třída"}
      </button>
    </div>
  );
  if (!ready) {
    if (at === null) return <>{tabs}<p className={Panels.note}>Vyber, které povolání jde nahoru.</p></>;
    const options = classOptions(index, ticked, search);
    return (
      <>
        {tabs}
        <ClassChoice
          label="Hledat povolání"
          options={options.classes.filter((c) => !picks.some((p) => p.name === c.name))}
          hidden={options.hidden}
          bookName={bookName}
          search={search}
          onSearch={setSearch}
          onPick={(c) => {
            setNewClass(c);
            setSearch("");
          }}
          onBooks={onBooks}
        />
      </>
    );
  }
  if (state !== "ready") return <>{tabs}<RulesState rules={{ state, retry }} /></>;

  const base = { ...next[at], sub: picks[at]?.sub ?? null };
  const offered = choicesAt(then.details[at], base);
  const entry = index.classes.find((c) => c.name === base.name && c.source === base.source);
  const roll = /^\d+$/.test(choice.roll.trim()) ? Number(choice.roll) : null;
  const die = then.details[at]?.hd;
  const rollOk = choice.hp === "average" || (roll !== null && roll >= 1 && roll <= (die || 20));
  const scores = offered.increase && !offered.boon && choice.increase === "scores";
  const { feat, first, second, two, raises } = choice;
  const taken = offered.increase && choice.increase === "feat" ? feat : null;
  const missing =
    (!rollOk && `Napiš hod od 1 do ${die || 20}.`) ||
    (scores && (!first || (two && (!second || first === second))) && "Vyber ability, nebo dej Později.") ||
    (offered.increase && choice.increase === "feat" && !feat && "Vyber feat, nebo dej Později.") ||
    (taken?.gain && !raises && "Vyber, kterou ability feat zvyšuje.");

  const plan = levelUpPlan({
    values,
    index,
    picks,
    details: now.details,
    next,
    nextDetails: then.details,
    feats,
    choice: {
      at,
      newClass,
      sub: choice.sub?.sub,
      roll: choice.hp === "roll" && rollOk ? roll : null,
      ...(scores && { scores: two ? { ...(first && { [first]: 1 }), ...(second && { [second]: 1 }) } : first ? { [first]: 2 } : {} }),
      ...(taken && {
        feat: { id: taken.id, name: taken.name, source: taken.source, ...(raises && raises !== "none" && { ability: raises, amount: taken.gain.amount, max: taken.gain.max }) },
      }),
      proficiency: ownOf("proeficiencyBonus").ticked,
    },
  });
  const lines = plan.lines.map((l) => {
    const mine = ownOf(l.field);
    const after = mine.after ?? l.after;
    return { ...l, after, ticked: l.locked || (mine.ticked ?? (mine.after !== undefined ? after.trim() !== l.before : l.ticked)) };
  });
  const leveled = { ...values, ...Object.fromEntries(plan.lines.filter((l) => l.locked).map((l) => [l.field, l.after])) };
  const subclasses = offered.subclass && entry ? subclassOptions(entry, ticked, search) : null;

  const save = async () => {
    setSaving(true);
    setProblem("");
    const result = await onSave(levelUpChanges(values, lines, { at: opened, title: plan.title, feat: taken?.id }));
    if (result.ok) return onClose();
    setSaving(false);
    if (!result.current) return setProblem("Uložit se nepodařilo. Zkus to znovu.");
    const changed = Object.keys(result.current);
    const names = changed.map((field) => LABELS[field]).filter(Boolean);
    return setProblem(`Mezitím se změnilo${names.length ? `: ${names.join(", ")}` : " něco v deníku"}. Zkontroluj to a potvrď znovu.`);
  };

  return (
    <div inert={saving}>
      {tabs}
      {subclasses &&
        (choice.sub ? (
          <p className={Styles.sub}>
            Podtřída: <b>{choice.sub.sub}</b>{" "}
            <button type="button" onClick={() => choose({ sub: null })}>
              Změnit
            </button>
          </p>
        ) : (
          <details className={Styles.part}>
            <summary>Vybrat podtřídu (nebo později)</summary>
            <ClassChoice
              label={`Hledat podtřídu pro ${base.name}`}
              options={subclasses.subclasses}
              hidden={subclasses.hidden}
              bookName={bookName}
              search={search}
              onSearch={setSearch}
              onPick={(s) => choose({ sub: { sub: s.name, subSource: s.source } })}
              onBooks={onBooks}
            />
          </details>
        ))}
      {offered.increase && (
        <Increase boon={offered.boon} {...{ choice, choose, values, leveled, feats, index, onBooks }} />
      )}
      <fieldset className={Styles.part}>
        <legend>HP</legend>
        <div className={Panels.actions}>
          <label>
            <input type="radio" name="hp" checked={choice.hp === "average"} onChange={() => choose({ hp: "average" })} /> průměr
            {die ? ` ${die / 2 + 1}` : ""}
          </label>
          <label>
            <input type="radio" name="hp" checked={choice.hp === "roll"} onChange={() => choose({ hp: "roll" })} /> hod{" "}
            <input
              className={Styles.roll}
              inputMode="numeric"
              aria-label="Hod na HP"
              value={choice.roll}
              onChange={(e) => choose({ hp: "roll", roll: e.target.value })}
            />
            {die ? ` z d${die}` : ""}
          </label>
        </div>
      </fieldset>

      <h3>Změní se</h3>
      <ul className={Styles.lines}>
        {lines
          .filter((l) => !l.hidden)
          .map((l) => (
            <Line key={l.field} line={l} onTick={(field, on) => change(field, { ticked: on })} onEdit={(field, after) => change(field, { after })} />
          ))}
      </ul>
      {plan.shown.length > 0 && <p className={Panels.note}>Samo se změní: {plan.shown.join(", ")}.</p>}
      {plan.kept.length > 0 && <p className={Panels.note}>Vlastní hodnota zůstane: {plan.kept.join(", ")}.</p>}
      <p className={Panels.note}>Útoky a nová kouzla si uprav ručně.</p>
      {plan.features.length > 0 && (
        <>
          <h3>Nové schopnosti</h3>
          {plan.features.map((f) => (
            <details key={f.id} className={Styles.gained}>
              <summary>{f.name}</summary>
              <Entries entries={f.entries} />
            </details>
          ))}
        </>
      )}
      {(notice || problem) && (
        <p role="alert" className={Panels.error}>
          {notice || problem}
        </p>
      )}
      <div className={Panels.confirm}>
        <button type="button" className={Panels.main} disabled={saving || Boolean(missing)} onClick={save}>
          {saving ? "Ukládám…" : "Level up"}
        </button>
        {missing && <span>{missing}</span>}
      </div>
    </div>
  );
}

// Takes the last level up back, after showing what returns and what stays.
function Undo({ values, onSave, onDone }) {
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const plan = undoPlan(values);
  if (!plan) return null;
  const named = (list) => list.filter((x) => LABELS[x.field]);
  const undo = async () => {
    setSaving(true);
    const result = await onSave(plan.changes);
    if (result.ok) onDone(plan.changes);
    setSaving(false);
    setAsking(Boolean(result.current));
    setProblem(result.ok ? "" : result.current ? "Mezitím se něco změnilo. Zkontroluj to a potvrď znovu." : "Vrátit se nepodařilo. Zkus to znovu.");
  };
  return (
    <div className={Styles.undo} inert={saving}>
      <div className={Panels.actions}>
        <span className={Panels.grow}>
          Poslední: {plan.entry.class}, {day(plan.entry.at)}
        </span>
        {!asking && (
          <button type="button" onClick={() => setAsking(true)}>
            Vrátit level up
          </button>
        )}
      </div>
      {asking && (
        <>
          <div className={Styles.changes}>
            <b>Vrátí se:</b>
            {named(plan.back).map((b) => (
              <div key={b.field}>
                {LABELS[b.field]}: {b.from.trim() || "prázdné"} → {b.to.trim() || "prázdné"}
              </div>
            ))}
            {plan.changes.some((c) => c.nameOfField === "_feats") && <div>Feat z tohoto levelu</div>}
          </div>
          {named(plan.stays).length > 0 && (
            <div className={Styles.changes}>
              <b>Zůstane, protože se to od té doby změnilo:</b>
              {named(plan.stays).map((s) => (
                <div key={s.field}>
                  {LABELS[s.field]}: {s.now.trim() || "prázdné"}
                </div>
              ))}
            </div>
          )}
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

// `onSave(changes)` resolves to { ok, current }, see saveMany.
export default function LevelUpPanel({ rules, values, onClose, ...p }) {
  const [touched, setTouched] = useState(false);
  const { classAndLevel } = values;
  const [known, setKnown] = useState(classAndLevel); // changed by someone else: say so before the next level
  const notice = classAndLevel === known ? "" : `Level se mezitím změnil jinde, teď je to ${classAndLevel || "prázdné"}. Zkontroluj, jestli chceš ještě další.`;
  return (
    <Panel title="Level up" onClose={onClose} keepOpen={touched}>
      {!canLevelUp(values) ? (
        <p className={Panels.note}>{currentClasses(values) ? "Level 20 je nejvyšší." : "Nejdřív vyber povolání."}</p>
      ) : rules.index ? (
        // another class text (an undo, the DM): the choices were made for the old one
        <Up key={classAndLevel} index={rules.index} values={values} notice={notice} onClose={onClose} setTouched={setTouched} {...p} />
      ) : (
        <RulesState rules={rules} />
      )}
      <Undo
        values={values}
        onSave={p.onSave}
        onDone={(changes) => setKnown(changes.find((c) => c.nameOfField === "classAndLevel")?.value ?? classAndLevel)}
      />
    </Panel>
  );
}
