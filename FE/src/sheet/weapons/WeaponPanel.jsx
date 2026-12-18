import { useRef, useState } from "react";
import { ABILITIES } from "../abilities.js";
import { tickedBooks } from "../rules/books.js";
import Entries from "../rules/Entries.jsx";
import RulesState from "../rules/RulesState.jsx";
import Panel from "../ui/Panel.jsx";
import Panels from "../ViewsPanel.module.css";
import Rules from "../rules/Rules.module.css";
import Styles from "./Weapon.module.css";
import { knowsMasteries } from "./attack.js";
import { recognise } from "./names.js";
import { addWeapon, damageText, isDice, notesText, numbersOf, readWeapons, rowCells, sameRow, setRow, tidy, weaponRow, writeHit } from "./rows.js";
import { useWeapons } from "./useWeapons.js";
import WeaponChoice from "./WeaponChoice.jsx";

const title = (id) => id && id[0].toUpperCase() + id.slice(1);
const sign = (n) => (n < 0 ? "−" : "+");
const CHANGED = "Řádek se mezitím změnil. Podívej se na něj znovu.";

// "DEX 3 + PB 4 − navíc 1"
const madeOf = (parts) => parts.map(({ name, n }, i) => `${i || n < 0 ? `${sign(n)} ` : ""}${name} ${n === null ? "?" : Math.abs(n)}`).join(" ");
const missing = (parts) => parts.filter((p) => p.n === null).map((p) => p.name).join(" a ");

const numberOf = (text) => (text.trim() === "" ? undefined : Number(text));
const validNumber = (text) => /^\s*([+-]?\d{1,2})?\s*$/.test(text);
const textOf = (n) => (n === undefined ? "" : String(n));

// A row with an unknown name starts from the settings it had under another one.
function startOf(row, data) {
  const now = weaponRow(row, data);
  const settings = readWeapons(data.values._weapons)[row];
  if (now.found || !settings) return now;
  return { settings, found: recognise(now.name, { ...data, base: settings.base }) };
}

function Result({ label, text, parts }) {
  return (
    <p className={Styles.result}>
      <span>{label}</span> <b>{text ?? "?"}</b>
      <small>{text === null ? `Nejde spočítat, v deníku chybí nebo neumím přečíst: ${missing(parts)}` : `= ${madeOf(parts) || "jen kostka"}`}</small>
    </p>
  );
}

function Explained({ name, label = name, entries }) {
  if (!entries) return <p>{label}</p>;
  return (
    <details>
      <summary>{label}</summary>
      <Entries entries={entries} />
    </details>
  );
}

// `row`: { row: number or null for a new one, notes: whether the sheet has that column }
function Weapon({ row: { row, notes }, data, texts, turn, ticked, bookName, onState, onConflict, onClose }) {
  const { values, old2014 } = data;
  const [seen] = useState(() => (row ? rowCells(row, values) : { name: "", hit: "", damage: "", notes: "" }));
  const [start] = useState(() => (row ? startOf(row, data) : null));
  const [base, setBase] = useState(start?.found ? { name: start.found.item ?? start.found.base.name, source: start.found.source, ...(start.found.spell && { spell: true }) } : null);
  const [choosing, setChoosing] = useState(!base);
  const [picked, setPicked] = useState(false); // the search had the focus and is gone
  const [name, setName] = useState(seen.name.trim());
  const stored = start?.settings ?? {};
  const [form, setForm] = useState({ ...stored, magic: textOf(stored.magic), hit: textOf(stored.hit), damage: textOf(stored.damage), dice: stored.dice ?? "", extra: stored.extra ?? "" });
  const busy = useRef(false); // a second click before the answer isn't a second weapon
  const set = (part) => {
    setForm((f) => ({ ...f, ...part }));
  };

  if (choosing && onState)
    return (
      <WeaponChoice
        data={data}
        ticked={ticked}
        bookName={bookName}
        onPick={(weapon, bonus) => {
          // a row keeps the name the player gave it; settings of another weapon don't fit
          if (base && (base.name !== weapon.name || base.source !== weapon.source || base.spell !== weapon.spell)) setForm({ magic: "", hit: "", damage: "", dice: "", extra: "" });
          setBase(weapon);
          setPicked(true);
          if (!row) setName(bonus ? `${weapon.name} +${bonus}` : weapon.name);
          else if (bonus) setForm((f) => ({ ...f, magic: String(bonus) }));
          setChoosing(false);
        }}
        onCancel={base ? () => setChoosing(false) : undefined}
      />
    );
  const found = base && recognise(name, { ...data, base });
  if (!found) return <p className={Panels.note}>V datech to není.</p>;

  const settings = tidy({ ...form, base, magic: numberOf(form.magic), hit: numberOf(form.hit), damage: numberOf(form.damage), as: name.trim() });
  const of = (s) => numbersOf(found, s, data);
  const result = of(settings);
  const automatic = of({});
  const hit = writeHit(result.hit, seen.hit);
  const damage = damageText(result.damage);
  const masteryByRules = knowsMasteries(turn);
  const mastery = settings.mastery ?? masteryByRules;
  const withMastery = found.base.mastery && !old2014;
  const note = notes && !found.spell && !seen.notes.trim() ? notesText(found.base, withMastery && mastery) : undefined;

  const problems = [
    ...(validNumber(form.magic) && validNumber(form.hit) && validNumber(form.damage) ? [] : ["Bonus je celé číslo od −99 do 99."]),
    ...(form.dice.trim() && !isDice(form.dice.trim()) ? ["Kostku napiš jako 1d10."] : []),
    ...(name.trim() ? [] : ["Řádek potřebuje název."]),
  ];
  const replaced = [
    ["Atk", seen.hit, hit],
    ["Damage", seen.damage, damage],
  ].filter(([, before, after]) => before.trim() && after !== null && before.trim() !== after);

  const save = async (e) => {
    e.preventDefault();
    if (problems.length || busy.current) return;
    busy.current = true;
    const write = { settings, name: name.trim() === seen.name.trim() ? undefined : name.trim(), cells: { hit, damage, notes: note } };
    let conflict = false;
    const change = row
      ? (now) => {
          conflict = !sameRow(row, now, seen);
          return setRow(row, { ...write, seen })(now);
        }
      : addWeapon(write);
    const r = await onState(change);
    busy.current = false;
    if (!r.ok) return; // the message shows and everything stays on screen
    if (conflict) onConflict();
    else onClose();
  };

  const style = (s) => {
    const byRules = automatic.styles.find((a) => a.name === s.name).on;
    const { [s.name]: _old, ...rest } = form.styles ?? {};
    return (
      <label key={s.name} className={Styles.tick}>
        <input type="checkbox" checked={s.on} onChange={(e) => set({ styles: e.target.checked === byRules ? rest : { ...rest, [s.name]: e.target.checked } })} />
        {s.name} +2
      </label>
    );
  };
  const tick = (label, checked, onChange) => (
    <label className={Styles.tick}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
  const field = (label, key, placeholder, more) => (
    <label>
      {label}
      <input value={form[key]} placeholder={placeholder} onChange={(e) => set({ [key]: e.target.value })} {...more} />
    </label>
  );
  const properties = texts.properties?.[found.base.edition] ?? {};

  return (
    <form className={Styles.weapon} onSubmit={save}>
      <div className={Panels.row}>
        <span className={Panels.grow}>
          Základ: <b>{found.item ?? found.base.name}</b>
          <small>{[found.item && found.item !== found.base.name && found.base.name, found.source && bookName(found.source)].filter(Boolean).join(" · ")}</small>
        </span>
        {onState && (
          <button type="button" autoFocus={picked} onClick={() => setChoosing(true)}>
            Změnit
          </button>
        )}
      </div>
      <div aria-live="polite">
        <Result label={result.hit.save ? "Save" : "Atk"} text={hit} parts={result.hit.parts} />
        {result.damage ? <Result label="Damage" text={damage} parts={result.damage.parts} /> : <p className={Panels.note}>Tahle zbraň nemá damage.</p>}
      </div>
      {onState && (
        <>
          {(!row || name !== seen.name.trim()) && (
            <label>
              Název
              <input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                }}
              />
            </label>
          )}
          <label>
            Ability
            <select value={form.ability ?? ""} onChange={(e) => set({ ability: e.target.value || undefined })}>
              <option value="">Automaticky ({title(automatic.ability) ?? "?"})</option>
              {ABILITIES.map((a) => (
                <option key={a.id} value={a.id}>
                  {title(a.id)}
                </option>
              ))}
            </select>
          </label>
          <div className={Styles.ticks}>
            {!found.spell && tick("Proficiency", settings.proficient !== false, (on) => set({ proficient: on ? undefined : false }))}
            {result.versatile && tick(`Obouruč (${result.versatile})`, Boolean(settings.twoHands), (on) => set({ twoHands: on || undefined }))}
            {found.base.properties.includes("Light") && tick("Druhá ruka (bez modifikátoru do damage)", Boolean(settings.offHand), (on) => set({ offHand: on || undefined }))}
            {result.styles.map(style)}
            {withMastery && tick(`Umím mastery ${found.base.mastery}`, mastery, (on) => set({ mastery: on === masteryByRules ? undefined : on }))}
          </div>
          <div className={Rules.numbers}>
            {!found.spell && field("Magic", "magic", String(found.magic), { inputMode: "numeric" })}
            {field(result.hit.save ? "Navíc DC" : "Navíc Atk", "hit", "0", { inputMode: "numeric" })}
            {field("Navíc Damage", "damage", "0", { inputMode: "numeric" })}
            {!found.spell && field("Vlastní kostka", "dice", found.base.dice ?? "")}
          </div>
          {field("Další damage", "extra", "1d8 fire", { maxLength: 100 })}
        </>
      )}
      {(withMastery || found.base.properties.length > 0 || found.base.entries) && (
        <div className={Styles.words}>
          {withMastery && <Explained name={found.base.mastery} label={`Mastery: ${found.base.mastery}`} entries={texts.masteries?.[found.base.mastery]} />}
          {found.base.properties.map((p) => (
            <Explained key={p} name={p} label={p === "Thrown" || p === "Ammunition" ? `${p} (${found.base.range ?? "?"})` : p} entries={p === "Special" ? found.base.entries : properties[p]} />
          ))}
        </div>
      )}
      {problems.map((text) => (
        <p key={text} className={Rules.warning}>
          {text}
        </p>
      ))}
      {onState && replaced.length > 0 && (
        <div className={Rules.changes}>
          Nahradí:
          {replaced.map(([label, before, after]) => (
            <div key={label}>
              {label}: „{before.trim()}“ → <b>{after}</b>
            </div>
          ))}
        </div>
      )}
      {onState && (
        <div className={Panels.actions}>
          <button type="submit" className={Panels.main} disabled={problems.length > 0}>
            {row ? "Zapsat do řádku" : "Přidat zbraň"}
          </button>
          <button type="button" onClick={onClose}>
            Zrušit
          </button>
        </div>
      )}
    </form>
  );
}

// What a weapon row is calculated from, and the search for a new one. Nothing is stored before the
// button. `weapon`: see Weapon.
export default function WeaponPanel({ weapon, values, turn, old2014, feats, spells, rules, error, reminder, onState, onClose }) {
  const { state, retry, data, properties, masteries } = useWeapons({ needed: true, values, old2014, feats, turn, spells });
  const [again, setAgain] = useState(0); // opens the row anew after a conflict
  const index = rules.index;
  const name = weapon.row ? String(values[`weaponName${weapon.row}`] ?? "").trim() : "";
  // a row with a spell can be read only with the spells
  const ready = data && spells.state !== "loading" && (index || rules.state !== "loading");
  return (
    <Panel title={weapon.row ? name || "Zbraň" : "Přidat zbraň"} onClose={onClose} keepOpen={Boolean(onState)}>
      {error}
      {reminder}
      {again > 0 && (
        <p role="alert" className={Panels.error}>
          {CHANGED}
        </p>
      )}
      {spells.state === "failed" && <RulesState rules={spells} />}
      {spells.state === "missing" && <p className={Panels.note}>Kouzla nejsou nahraná, hledají se jen zbraně.</p>}
      {ready ? (
        <Weapon
          key={again}
          row={weapon}
          data={data}
          texts={{ properties, masteries }}
          turn={turn}
          ticked={index ? tickedBooks(values, index) : null}
          bookName={(code) => index?.books.find((b) => b.code === code)?.name || code}
          onState={onState}
          onConflict={() => setAgain((n) => n + 1)}
          onClose={onClose}
        />
      ) : (
        <RulesState rules={data ? { state: "loading" } : { state, retry }} />
      )}
    </Panel>
  );
}
