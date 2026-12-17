import { useEffect, useRef, useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Rules from "../rules/Rules.module.css";
import Panel from "../ui/Panel.jsx";
import { damage, giveTemp, heal, hpChange, readHp, setMaxMod } from "./hp.js";

const MOST = 999;
const amountIn = (text) => (/^\d{1,3}$/.test(text.trim()) ? Number(text) : 0);
const modIn = (text) => (/^[+-]?\d{1,3}$/.test(text.trim()) ? Number(text) : text.trim() === "" ? 0 : null);
const NAMES = { currentHitPoints: "HP", temporaryHitPoints: "Temp HP", currentHitPointsMaximum: "Max HP" };

function problemOf(values, field) {
  const text = String(values[field] ?? "").trim();
  return text ? `${NAMES[field]} „${text}“ neumím přečíst. Přepiš je v deníku na číslo.` : `Nejdřív vyplň ${NAMES[field]} v deníku.`;
}

// Damage, healing, temporary HP and the modifier of the maximum. It stays open for the next hit.
export default function HpPanel({ values, saving, onState, error, reminder, onClose }) {
  const { hp, full, temp, max, top, mod, problems, form } = readHp(values);
  const [amount, setAmount] = useState("");
  const [said, setSaid] = useState("");
  const [modText, setModText] = useState(mod ? String(mod) : "");
  const [also, setAlso] = useState(null); // null: what is right for this change
  const first = useRef(null);
  const busy = useRef(false); // a second click before the answer isn't a second hit
  // an opening window puts the focus on its "Zavřít"
  useEffect(() => first.current?.focus(), []);

  const n = amountIn(amount);
  const nextMod = modIn(modText);
  const raising = nextMod !== null && nextMod > mod;
  // less of a lowered maximum heals nothing by itself
  const alsoCurrent = also ?? !(raising && mod < 0);
  const canMove = hp !== null && !full;

  const run = async (change, options, nothing) => {
    if (busy.current) return false;
    busy.current = true;
    setSaid("");
    const r = await onState(change, options);
    busy.current = false;
    if (!r.ok) return false;
    const after = { ...r.from, ...r.stored };
    setSaid(hpChange(r.from, after) || (readHp(after).hp === null ? "HP se mezitím změnily na něco, co neumím přečíst. Nic se nezapočítalo." : nothing));
    return true;
  };
  const use = (make, nothing, options) => async () => {
    if (await run(make(n), options, nothing)) setAmount("");
    first.current?.focus();
  };
  const setMod = async (e) => {
    e.preventDefault();
    if (nextMod === null || nextMod === mod) return;
    if (await run(setMaxMod(nextMod, { alsoCurrent: alsoCurrent && canMove }), {}, "Modifikátor uložen.")) setAlso(null);
  };

  return (
    <Panel title="Hit Points" onClose={onClose}>
      {error}
      {reminder}
      {form && (
        <p>
          <b>
            {form.name} {form.hp}
          </b>{" "}
          / {form.max}
          <small>Zranění a léčení jde nejdřív sem. Zranění od DM jde do tvých HP, ta forma na DM Screenu není.</small>
        </p>
      )}
      <p>
        <b>HP {hp ?? "?"}</b> / {top ?? "?"}
        {mod !== 0 && max !== null && ` (${max} ${mod > 0 ? "+" : "−"}${Math.abs(mod)})`} · Temp {temp ?? "?"}
      </p>
      {problems.map((field) => (
        <p key={field} className={Rules.warning}>
          {problemOf(values, field)}
          {field === "currentHitPointsMaximum" && hp !== null && " Léčení se na něm nezastaví."}
        </p>
      ))}
      <div className={Panels.actions}>
        <input
          ref={first}
          className={Rules.roll}
          inputMode="numeric"
          aria-label="Kolik HP"
          placeholder="0"
          maxLength={3}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <button type="button" disabled={!n || saving || (hp === null && !form) || temp === null} onClick={use(damage, "HP už jsou na 0.", { damage: n })}>
          Zranění
        </button>
        <button type="button" disabled={!n || saving || (hp === null && !form)} onClick={use(heal, "HP už jsou plná.")}>
          Léčení
        </button>
        <button type="button" disabled={!n || saving || temp === null} onClick={use(giveTemp, `Máš ${temp} Temp HP, menší je nenahradí.`)}>
          Temp HP
        </button>
      </div>
      <p role="status">{said}</p>
      <form className={Rules.part} onSubmit={setMod}>
        <div className={Panels.actions}>
          <label>
            Max HP modifier{" "}
            <input className={Rules.roll} inputMode="text" placeholder="+0" maxLength={4} value={modText} onChange={(e) => setModText(e.target.value)} />
          </label>
          <button type="submit" disabled={saving || nextMod === null || nextMod === mod}>
            Nastavit
          </button>
        </div>
        {nextMod === null && <p className={Rules.warning}>Napiš celé číslo do {MOST}, třeba 5 nebo -10.</p>}
        {canMove && nextMod !== null && nextMod !== mod && (raising || max !== null) && (
          <label>
            <input type="checkbox" checked={alsoCurrent} onChange={(e) => setAlso(e.target.checked)} />{" "}
            {raising ? `Přidat ${nextMod - mod} i k aktuálním HP` : "Snížit aktuální HP na nové maximum, když jsou nad ním"}
          </label>
        )}
        <small>Třeba Aid (+5). Číslo v poli Max se nemění a DM vidí součet.</small>
      </form>
    </Panel>
  );
}
