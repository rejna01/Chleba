import { useEffect, useMemo, useRef, useState } from "react";
import Frame from "../ui/Frame.jsx";
import { useDraft } from "../ui/useDraft.js";
import RulesState from "../rules/RulesState.jsx";
import Statblock from "../rules/Statblock.jsx";
import { currentClasses } from "../rules/classes.js";
import { damage, editCompanion, heal, hpNow, setHp, setTempHp } from "../rules/companionList.js";
import { statblockFor } from "../rules/statblock.js";
import { useClassDetails } from "../rules/useClassDetails.js";
import { useCreature } from "../rules/useCreatures.js";

const number = (text, least) => (/^\d{1,4}$/.test(text.trim()) && Number(text) >= least ? Number(text) : null);

// `least`: the smallest number that is saved; anything else puts the old one back
function NumberField({ value, label, least = 0, onSave }) {
  const field = useDraft(value === null ? "" : String(value), (text) => {
    const n = number(text, least);
    if (n !== null) onSave(n);
  });
  return (
    <input
      className="sheet-companion-number"
      inputMode="numeric"
      aria-label={label}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      {...field}
    />
  );
}

// The armor class; `type` is there when the player has to write the number.
function ArmorClass({ ac, name, type }) {
  return (
    <span>
      <b>AC</b> {type && <NumberField value={null} label={`AC: ${name}`} least={1} onSave={type} />} {ac.text || (!type && "?")}
      {ac.byRules && <small> podle pravidel {ac.byRules}</small>}
    </span>
  );
}

function HitPoints({ c, name, hp, editable, type, save }) {
  const [amount, setAmount] = useState("1");
  const now = hpNow(c, hp.max);
  const by = number(amount, 1);
  const ready = by !== null && now !== null;
  const temp = c.tempHp || 0;
  const max = hp.max ?? (type ? <NumberField value={null} label={`Maximum HP: ${name}`} least={1} onSave={type} /> : "?");
  return (
    <span className="sheet-companion-hp">
      <b>HP</b>
      {editable && (
        <button type="button" className="sheet-mini" aria-label={`Ubrat HP: ${name}`} disabled={!ready} onClick={() => save(damage(c.id, by, hp.max))}>
          −
        </button>
      )}
      {editable ? <NumberField value={now} label={`HP: ${name}`} onSave={(n) => save(setHp(c.id, n, hp.max))} /> : now ?? "?"}
      <span>/ {max}</span>
      {editable && (
        <>
          <button type="button" className="sheet-mini" aria-label={`Přidat HP: ${name}`} disabled={!ready} onClick={() => save(heal(c.id, by, hp.max))}>
            +
          </button>
          <label>
            o{" "}
            <input
              className="sheet-companion-number"
              inputMode="numeric"
              aria-label={`O kolik HP: ${name}`}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
        </>
      )}
      {(editable || temp > 0) && (
        <label>
          Temp {editable ? <NumberField value={temp} label={`Temp HP: ${name}`} onSave={(n) => save(setTempHp(c.id, n))} /> : temp}
        </label>
      )}
      {hp.max === null && hp.text && <small>{hp.text}</small>}
      {hp.byRules && <small>podle pravidel {hp.byRules}</small>}
    </span>
  );
}

function Pick({ label, value, options, editable, onPick }) {
  if (!editable) return value ? <span>{`${label}: ${value}`}</span> : null;
  return (
    <label>
      {label}{" "}
      <select value={value || ""} onChange={(e) => onPick(e.target.value)}>
        {!value && <option value="">vyber</option>}
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

// What is left when the creature isn't there: the player's own numbers.
const withoutData = ({ typed = {} }) => ({
  subtitle: "", ac: { text: String(typed.ac || "") }, hp: { max: typed.hp || null, text: "" },
  speed: "", scores: [], details: [], sections: [], choice: null, spellLevel: null,
});

function Companion({ c, p }) {
  const { creature, state, retry } = useCreature(c);
  // its abilities from the class are the only thing the class is loaded for
  const growing = creature?.growth?.class;
  const picks = useMemo(() => (growing ? (currentClasses(p.rawValues) || []).filter((x) => x.name === growing) : []), [growing, p.rawValues]);
  const { details, state: known } = useClassDetails(picks);
  const s = creature || c.own ? statblockFor(creature, { values: p.rawValues, companion: c, details }) : withoutData(c);
  const { save } = p.onCompanion;
  const name = c.label || c.name;
  const edit = (part) => save(editCompanion(c.id, part));
  // while it is loading, nobody has to write anything
  const asks = p.editable && (c.own || creature || state === "unknown" || state === "missing");
  const type = (key) => (n) => edit(c.own ? { own: { ...c.own, [key]: String(n) } } : { typed: { [key]: n } });

  const box = useRef(null);
  // layout mode measures boxes again after a "load" inside them
  useEffect(() => {
    box.current?.dispatchEvent(new Event("load"));
  }, [c, state, known]);

  const level = s.spellLevel;
  const choice = (s.choice || level) && (
    <>
      {s.choice && <Pick label={s.choice.label} value={s.choice.picked} options={s.choice.options} editable={p.editable} onPick={(v) => edit({ choice: v })} />}
      {level && (
        <Pick
          label="Level kouzla"
          value={String(level.picked)}
          options={Array.from({ length: 10 - level.from }, (_, i) => String(level.from + i))}
          editable={p.editable}
          onPick={(v) => edit({ spellLevel: Number(v) })}
        />
      )}
    </>
  );
  return (
    <div ref={box}>
      <div className="sheet-companion-name">
        <strong>{name}</strong>
        {c.label && c.label !== c.name && <small>{c.name}</small>}
        {p.editable && p.onEditCompanion && (
          <button type="button" className="sheet-mini" aria-label={`Upravit ${name}`} title="Upravit" onClick={() => p.onEditCompanion({ companion: c, ac: s.ac, hp: s.hp })}>
            ✎
          </button>
        )}
      </div>
      {!c.own && !creature && (state === "unknown" ? <p className="sheet-feature-info">{c.name} není v datech pravidel.</p> : <RulesState rules={{ state, retry }} />)}
      <Statblock
        s={s}
        choice={choice}
        ac={<ArmorClass ac={s.ac} name={name} type={asks && (s.ac.unknown || !s.ac.text) ? type("ac") : null} />}
        hp={<HitPoints c={c} name={name} hp={s.hp} editable={p.editable} type={asks ? type("hp") : null} save={save} />}
      />
    </div>
  );
}

// Creatures that fight at the character's side.
export function CompanionsSection(p) {
  const { companions } = p;
  const ids = companions.map((c) => c.id).join();
  const [shown, setShown] = useState({ ids, id: companions[0]?.id });
  if (shown.ids !== ids) {
    const before = shown.ids.split(",");
    const added = companions.find((c) => !before.includes(c.id)); // a new one is shown at once
    setShown({ ids, id: added?.id ?? shown.id });
  }
  const current = companions.find((c) => c.id === shown.id) || companions[0];
  return (
    <Frame title={p.section.title}>
      <div className="sheet-companion-tabs">
        {companions.length > 1 &&
          companions.map((c) => (
            <button key={c.id} type="button" className="sheet-add" aria-pressed={c.id === current.id} onClick={() => setShown({ ids, id: c.id })}>
              {c.label || c.name}
            </button>
          ))}
        {!companions.length && <p className="sheet-feature-info">Zatím žádní společníci.</p>}
        {p.editable && p.onAddCompanion && (
          <button type="button" className="sheet-add" onClick={p.onAddCompanion}>
            + Společník
          </button>
        )}
      </div>
      {current && <Companion key={current.id} c={current} p={p} />}
    </Frame>
  );
}
