import { useMemo, useState } from "react";
import Styles from "./Cheat.module.css";
import Entries from "../rules/Entries.jsx";
import FeatText from "../rules/FeatText.jsx";
import RulesState from "../rules/RulesState.jsx";
import { foundFeats } from "../rules/feats.js";
import { newId } from "../rules/newId.js";
import SpellText from "../spells/SpellText.jsx";
import { RuleText } from "../state/RuleText.jsx";
import { CONDITIONS, EXHAUSTION, readConcentration, readConditions, readExhaustion } from "../state/conditions.js";
import { nowLines } from "../emanations/emanations.js";
import FormTab from "../forms/FormTab.jsx";
import { leaveForm } from "../forms/forms.js";
import { readForms } from "../forms/stored.js";
import { turnForm } from "../forms/turnForm.js";
import { useFormBlock } from "../forms/useFormBlock.js";
import { KINDS, TABS, addOwn, hide, pin, readCheat, removeOwn, show, unpin } from "./cheatList.js";
import FloatingWindow from "./FloatingWindow.jsx";
import { summary, taken } from "./notes.js";
import { turnLines } from "./turn.js";

function LineText({ line, old2014, onLeave }) {
  if (line.leave)
    return (
      <div className={Styles.actions}>
        <button type="button" disabled={!onLeave} onClick={onLeave}>
          Vrátit se do své podoby
        </button>
      </div>
    );
  if (line.basic) return <RuleText name={line.name} kind="actions" old2014={old2014} />;
  if (line.feat) return <FeatText feat={line.feat} />;
  if (line.spell) return <SpellText spell={line.spell} />;
  if (line.mine) return <p>{line.note || "Bez poznámky."}</p>;
  return <Entries entries={line.entries} />;
}

function Line({ line, pinned, hidden, noSpells, old2014, save, onLeave }) {
  const [open, setOpen] = useState(false);
  const off = line.spell && noSpells;
  return (
    <li className={off ? Styles.offLine : undefined}>
      <button type="button" className={Styles.line} aria-expanded={open} onClick={() => setOpen(!open)}>
        {pinned && <span aria-label="Připnuté">★ </span>}
        {line.name}
        {line.max && (
          <b>
            {" "}
            {line.left}/{line.max}
          </b>
        )}
        {line.from && <small> {line.from}</small>}
        {off && <small> {off}</small>}
        {line.mine && line.note && !open && <small> {line.note}</small>}
      </button>
      {open && (
        <div className={Styles.text}>
          <LineText line={line} old2014={old2014} onLeave={onLeave} />
          {save && (
            <div className={Styles.actions}>
              {hidden ? (
                <button type="button" onClick={() => save(show(line.id))}>
                  Vrátit
                </button>
              ) : (
                <>
                  <button type="button" onClick={() => save((pinned ? unpin : pin)(line.id))}>
                    {pinned ? "★ Odepnout" : "☆ Připnout"}
                  </button>
                  <button type="button" onClick={() => save(line.mine ? removeOwn(line.id) : hide(line.id))}>
                    {line.mine ? "Odebrat" : "Skrýt"}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

const Lines = ({ list, ...rest }) => list.length > 0 && <ul>{list.map((line) => <Line key={line.id} line={line} {...rest} />)}</ul>;

const Folded = ({ title, off, list, ...rest }) =>
  list.length > 0 && (
    <details className={off ? Styles.off : undefined}>
      <summary>
        {title} ({list.length}){off && <em> {off}</em>}
      </summary>
      <Lines list={list} {...rest} />
    </details>
  );

function Group({ kind, lines, reason, noSpells, used, onUsed, ...rest }) {
  const { pinned, own, spells, basic, hidden } = lines;
  return (
    <section className={Styles.group} data-off={used || Boolean(reason) || undefined}>
      <h3>
        <span>{KINDS[kind]}</span>
        {reason && <em>{reason}</em>}
        <button type="button" aria-pressed={used} onClick={onUsed}>
          Použito
        </button>
      </h3>
      <Lines list={pinned} pinned noSpells={noSpells} {...rest} />
      <Lines list={own} {...rest} />
      <Folded title="Kouzla" off={noSpells} list={spells} {...rest} />
      <Folded title="Základní akce" list={basic} {...rest} />
      {rest.save && <Folded title="Skryté" list={hidden} hidden {...rest} />}
    </section>
  );
}

function OwnLine({ save }) {
  const [line, setLine] = useState(null);
  if (!line)
    return (
      <button type="button" onClick={() => setLine({ kind: "action", name: "", note: "" })}>
        + Vlastní řádek
      </button>
    );
  const set = (key) => (e) => setLine({ ...line, [key]: e.target.value });
  return (
    <form
      className={Styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (!line.name.trim()) return;
        save(addOwn({ ...line, id: newId(), name: line.name.trim(), note: line.note.trim() }));
        setLine(null);
      }}
    >
      <select aria-label="Druh" value={line.kind} onChange={set("kind")}>
        {Object.entries(KINDS).map(([kind, name]) => (
          <option key={kind} value={kind}>
            {name}
          </option>
        ))}
      </select>
      <input autoFocus aria-label="Název" placeholder="Název" maxLength={80} value={line.name} onChange={set("name")} />
      <textarea aria-label="Poznámka" placeholder="Poznámka" rows={2} maxLength={1000} value={line.note} onChange={set("note")} />
      <div className={Styles.actions}>
        <button type="submit" disabled={!line.name.trim()}>
          Přidat
        </button>
        <button type="button" onClick={() => setLine(null)}>
          Zrušit
        </button>
      </div>
    </form>
  );
}

const NOTHING = { action: false, bonus: false, reaction: false };

function Turn({ p, old2014, conditions, form, block }) {
  const { values, turn, automatic, spells, auras, cheat, editable, used, onUsed } = p;
  const { picks, details, index } = turn;
  const { list: resources, picked, rules } = automatic.resources;
  const feats = useMemo(() => [...p.feats, ...(index ? foundFeats(index, values, p.feats) : [])], [index, values, p.feats]);
  const lines = turnLines({ picks, details, feats, index, values, spells, resources, cheat: readCheat(cheat.text), old2014, form: turnForm({ form, statblock: block.statblock, druid: p.druid }) });
  const reasons = taken(conditions);
  const level = readExhaustion(values);
  const held = readConcentration(values);
  const save = editable ? cheat.save : undefined;
  const now = [
    ...conditions.map((c) => [c.n, summary(c.n, { old2014 }) || c.t || "vlastní stav"]),
    ...(level ? [[`Exhaustion ${level}`, summary(EXHAUSTION, { old2014, level })]] : []),
    ...(held.on ? [["Concentration", [held.spell || "držíš kouzlo", auras.find((a) => a.runs === "spell")?.range].filter(Boolean).join(" · ")]] : []),
    ...nowLines(auras),
  ];
  return (
    <>
      {cheat.error && <p role="alert">{cheat.error}</p>}
      {now.length > 0 && (
        <ul className={Styles.now}>
          {now.map(([name, what], i) => (
            <li key={i}>
              <b>{name}:</b> {what}
            </li>
          ))}
        </ul>
      )}
      {!picked && (
        <p>
          Vyber povolání, ať se tu ukážou jeho schopnosti.{" "}
          {editable && (
            <button type="button" onClick={p.onPickClass}>
              Vybrat povolání
            </button>
          )}
        </p>
      )}
      {picked && rules.state !== "ready" && <RulesState rules={rules} />}
      {Object.keys(KINDS).map((kind) => (
        <Group
          key={kind}
          kind={kind}
          lines={lines[kind]}
          reason={reasons[kind]}
          noSpells={lines.noSpells}
          onLeave={p.onState && (() => p.onState(leaveForm()))}
          used={used[kind]}
          onUsed={() => onUsed({ ...used, [kind]: !used[kind] })}
          old2014={old2014}
          save={save}
        />
      ))}
      {lines.unpicked.length > 0 && <p>{lines.unpicked.join(", ")}: napiš ke schopnosti, co sis vybral, a ukáže se to tady.</p>}
      <div className={Styles.actions}>
        <button type="button" onClick={() => onUsed(NOTHING)}>
          Nový tah
        </button>
        {save && <OwnLine save={save} />}
      </div>
    </>
  );
}

function Conditions({ p, old2014, conditions }) {
  const [open, setOpen] = useState(null);
  const level = readExhaustion(p.values);
  const active = [...new Set(conditions.map((c) => c.n)), ...(level ? [EXHAUSTION] : [])];
  const rest = [...CONDITIONS, EXHAUSTION].sort().filter((n) => !active.includes(n));
  return (
    <>
      {p.onEdit && (
        <div className={Styles.actions}>
          <button type="button" onClick={p.onEdit}>
            Upravit
          </button>
        </div>
      )}
      <ul>
        {[...active, ...rest].map((n) => (
          <li key={n} data-active={active.includes(n) || undefined} className={Styles.condition}>
            <button type="button" className={Styles.line} aria-expanded={open === n} onClick={() => setOpen(open === n ? null : n)}>
              <b>
                {n}
                {n === EXHAUSTION && level > 0 && ` ${level}`}
              </b>
              <small> {summary(n, { old2014, level }) || conditions.find((c) => c.n === n)?.t || "Vlastní stav."}</small>
            </button>
            {open === n && (
              <div className={Styles.text}>
                <RuleText name={n} old2014={old2014} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

// "Tahák": what the character can do now and what the conditions mean. `p` is listed in Sheet.jsx.
export default function CheatSheet(p) {
  const { onTab, onClose, automatic, values, druid } = p;
  const { form } = readForms(values._wildShape);
  const block = useFormBlock({ form, values, druid });
  const tabs = { ...TABS, ...(form && { form: form.name }) };
  const tab = Object.hasOwn(tabs, p.tab) ? p.tab : "turn"; // the form may have ended
  const props = { p, old2014: automatic.old2014, conditions: readConditions(values), form, block };
  return (
    <FloatingWindow
      title="Tahák"
      onClose={onClose}
      tabs={Object.entries(tabs).map(([key, name]) => (
        <button key={key} type="button" aria-pressed={key === tab} onClick={() => onTab(key)}>
          {name}
        </button>
      ))}
    >
      {tab === "conditions" && <Conditions {...props} />}
      {tab === "turn" && <Turn {...props} />}
      {tab === "form" && <FormTab form={form} block={block} druid={druid} onState={p.onState} onForms={p.onForms} />}
    </FloatingWindow>
  );
}
