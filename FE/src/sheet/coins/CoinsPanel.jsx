import { useEffect, useRef, useState } from "react";
import Panels from "../ViewsPanel.module.css";
import Rules from "../rules/Rules.module.css";
import Styles from "./Coins.module.css";
import Panel from "../ui/Panel.jsx";
import { newId } from "../rules/newId.js";
import { COINS, coinName, coinsText, totalText, worth } from "./money.js";
import { EP_LENGTH, MAIN, NAME_LENGTH, addWallet, book, booked, coinsShown, plan, readWallets, removeProblem, removeWallet, renameWallet, setEp, undo, undoProblem } from "./wallets.js";

const KINDS = { add: "Přidat", spend: "Utratit", move: "Přesunout" };
const SIGNS = { add: "+", spend: "−", move: "" };
const CHANGED = "Mezitím se něco změnilo. Zkontroluj to a potvrď znovu.";
const EMPTY = { amounts: {}, note: "" };
const day = (at) => (Number.isNaN(Date.parse(at)) ? "" : new Date(at).toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric" }));

// The name of a new wallet or another one of an old wallet.
function NameForm({ label, button, start = "", onSave, onCancel }) {
  const [name, setName] = useState(start);
  const first = useRef(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <form
      className={Panels.confirm}
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave(name);
      }}
    >
      <input ref={first} className={Panels.grow} aria-label={label} placeholder="Třeba Truhla doma" maxLength={NAME_LENGTH} value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" disabled={!name.trim()}>
        {button}
      </button>
      <button type="button" onClick={onCancel}>
        Zrušit
      </button>
    </form>
  );
}

const EP_KINDS = { normal: "Normální: 1 EP = ½ gp", own: "Vlastní měna", off: "Nepoužíváme" };

// What EP is for this character.
function EpForm({ ep, some, onSave, onCancel }) {
  const [kind, setKind] = useState(ep.kind);
  const [name, setName] = useState(ep.kind === "own" ? ep.name : "");
  const first = useRef(null);
  useEffect(() => first.current?.focus(), []);
  const ready = kind !== "own" || name.trim();
  return (
    <form
      className={Styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSave({ kind, name });
      }}
    >
      <fieldset className={Styles.ep}>
        <legend>Co je u vás EP?</legend>
        {Object.entries(EP_KINDS).map(([k, label]) => (
          <label key={k}>
            <input ref={k === ep.kind ? first : undefined} type="radio" name="ep" checked={k === kind} onChange={() => setKind(k)} /> {label}
          </label>
        ))}
      </fieldset>
      {kind === "own" && (
        <>
          <input aria-label="Název měny" placeholder="Třeba Underdark" autoComplete="off" maxLength={EP_LENGTH} value={name} onChange={(e) => setName(e.target.value)} />
          <p className={Panels.note}>Neplatí se s ní za jiné mince a nepočítá se do celku. Kurz k zlaťákům nemá.</p>
        </>
      )}
      {kind === "off" && some && <p className={Panels.note}>Ještě nějaké máš, políčko zmizí, až bude všude 0.</p>}
      <div className={Panels.actions}>
        <button type="submit" className={Panels.main} disabled={!ready}>
          Uložit
        </button>
        <button type="button" onClick={onCancel}>
          Zrušit
        </button>
      </div>
    </form>
  );
}

// "GP 222 → 210, SP 17 → 12" of one wallet
const previewOf = (wallet, delta, ep) =>
  COINS.filter((c) => delta[c]).map((c) => `${coinName(c, ep)} ${wallet.coins[c]} → ${wallet.coins[c] + delta[c]}`).join(", ");

function History({ values, wallets, log, ep, onUndo }) {
  if (!log.length) return null;
  const nameOf = (part) => wallets.find((w) => w.id === part?.wallet)?.name ?? (part?.name || "odebraná peněženka");
  const problem = undoProblem(values, log[0].id);
  return (
    <>
      <h3>Naposledy</h3>
      <ul className={Panels.history}>
        {log.map((e, i) => (
          <li key={e.id}>
            <span className={`${Panels.grow} ${Styles.text}`}>
              {SIGNS[e.kind]}
              {coinsText(e.asked, ep)} · {e.parts.map(nameOf).join(" → ")}
              {typeof e.note === "string" && ` · ${e.note}`}
              <small>
                {day(e.at)}
                {i === 0 && problem && ` Nejde vrátit: ${problem}`}
              </small>
            </span>
            {i === 0 && (
              <button type="button" disabled={Boolean(problem)} onClick={() => onUndo(e.id)}>
                Vrátit
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

// Adds, spends and moves coins of the wallets; nothing is stored before the main button. `start`: the id of
// the wallet to open. `onState(change)` as in useSheetState; `onFresh` loads what other devices changed.
export default function CoinsPanel({ values, start = MAIN, error, reminder, onState, onFresh, onClose }) {
  const read = readWallets(values);
  const { wallets, log, ep, broken } = read;
  const boxes = coinsShown(read).reverse(); // the order of the boxes on the sheet
  const [open, setOpen] = useState(start);
  const [kind, setKind] = useState("spend");
  const [target, setTarget] = useState(null);
  const [form, setForm] = useState(() => ({ ...EMPTY, id: newId() })); // the id stays for all tries of one change
  const [asking, setAsking] = useState(null); // "new", "rename", "remove" or "ep"
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const busy = useRef(false); // a second click before the answer
  const first = useRef(null);
  useEffect(() => {
    if (!saving) first.current?.focus(); // also after saving, for the next change
  }, [saving]);

  const fresh = useRef(onFresh);
  useEffect(() => {
    fresh.current = onFresh;
  }, [onFresh]);
  useEffect(() => void fresh.current(), []);

  const exists = (id) => wallets.some((w) => w.id === id);
  const wallet = wallets.find((w) => w.id === open) || wallets[0];
  // another device removed the chosen one: the coins must not go elsewhere by themselves
  const gone = !exists(open) || (kind === "move" && !exists(target));
  const others = wallets.filter((w) => w !== wallet);
  const already = !saving && booked(values, form.id); // its answer got lost, but it is stored
  const unreadable = COINS.filter((c) => wallets[0].coins[c] === null);

  // another change is meant, so it is no repeat of the one before
  const edit = (part) => {
    setForm((f) => ({ ...f, ...part, id: newId() }));
    setProblem("");
  };
  const choose = (set) => (next) => {
    set(next);
    setAsking(null);
    edit({});
  };
  const firstBut = (id) => wallets.find((w) => w.id !== id)?.id ?? null;
  const pickKind = choose((next) => {
    setKind(next);
    if (next === "move") setTarget(firstBut(open));
  });
  const pickTarget = choose(setTarget);
  const openWallet = (id) => {
    choose(setOpen)(id);
    if (kind !== "move" || (target !== id && exists(target))) return;
    setTarget(firstBut(id));
    if (firstBut(id)) return;
    setKind("spend"); // nowhere to move, and what was typed wasn't meant to be spent
    edit({ amounts: {} });
  };
  const another = () => setForm({ ...EMPTY, id: newId() });

  const typed = boxes.filter((c) => (form.amounts[c] ?? "").trim());
  const wrong = typed.some((c) => !/^\d+$/.test(form.amounts[c].trim()));
  const what = { kind, from: open, ...(kind === "move" && { to: target }), coins: Object.fromEntries(typed.map((c) => [c, Number(form.amounts[c])])) };
  const planned = gone ? { problem: "Peněženka už neexistuje, vyber znovu." } : wrong ? { problem: "Piš jen celá čísla." } : plan(values, what);

  // resolves to whether `done` is true about what is stored now
  const send = async (change, done) => {
    if (busy.current) return false;
    busy.current = true;
    setSaving(true);
    setProblem("");
    const r = await onState(change);
    busy.current = false;
    setSaving(false);
    if (!r.ok) return false; // said by `error`, and the values are loaded again
    fresh.current();
    const stored = done({ ...r.from, ...r.stored });
    if (!stored) setProblem(CHANGED);
    return stored;
  };
  const has = (id, fits = () => true) => (after) => readWallets(after).wallets.some((w) => w.id === id && fits(w));
  const save = async (e) => {
    e.preventDefault();
    if (!planned.parts || already) return;
    const change = book({ id: form.id, at: new Date().toISOString(), note: form.note, ...what });
    if (await send(change, (after) => booked(after, form.id))) another();
  };
  const add = async (name) => {
    const id = newId();
    if (await send(addWallet({ id, name }), has(id))) openWallet(id);
  };
  const rename = async (name) => {
    if (await send(renameWallet(wallet.id, name), has(wallet.id))) setAsking(null);
  };
  const saveEp = async (next) => {
    const isSo = (after) => !Object.keys(setEp(next)(after)).length;
    if (await send(setEp(next), isSo)) setAsking(null);
  };
  const together = Object.fromEntries(COINS.map((c) => [c, wallets.reduce((sum, w) => sum + (w.coins[c] ?? 0), 0)]));
  const stuck = asking === "remove" ? removeProblem(values, wallet.id) : "";
  const remove = async () => {
    if (await send(removeWallet(wallet.id, { id: newId(), at: new Date().toISOString() }), (after) => !has(wallet.id)(after))) {
      setOpen(MAIN);
      setKind("spend");
      setAsking(null);
      another();
    }
  };

  return (
    <Panel title="Coins" onClose={onClose} keepOpen={typed.length > 0 || ["new", "rename", "ep"].includes(asking)}>
      <div inert={saving}>
        {error}
        {reminder}
        {broken && <p className={Rules.warning}>Uložené peněženky neumím přečíst, nic v nich neměním.</p>}
        {unreadable.length > 0 && (
          <p className={Rules.warning}>
            {unreadable.map((c) => `Políčko ${coinName(c, ep)} „${String(values[c]).trim()}“ neumím přečíst, nepočítám ho.`).join(" ")}
          </p>
        )}
        {!broken && (
          <>
            <div className={Styles.wallets}>
              {wallets.map((w) => (
                <button key={w.id} type="button" className={Styles.text} aria-pressed={w.id === open} onClick={() => openWallet(w.id)}>
                  {w.name} <small>{totalText(w.coins, ep)}</small>
                </button>
              ))}
              <button type="button" onClick={() => setAsking("new")}>
                + Peněženka
              </button>
              <button type="button" onClick={() => setAsking("ep")}>
                Nastavení
              </button>
            </div>
            {asking === "new" && <NameForm label="Název peněženky" button="Přidat" onSave={add} onCancel={() => setAsking(null)} />}
            {asking === "ep" && <EpForm ep={ep} some={wallets.some((w) => w.coins.ep !== 0)} onSave={saveEp} onCancel={() => setAsking(null)} />}
            {others.length > 0 && <p className={Panels.note}>Celkem {totalText(together, ep)}</p>}
            <div className={Panels.confirm}>
              <span className={`${Panels.grow} ${Styles.text}`}>
                <b>{wallet.name}:</b> {coinsText(wallet.coins, ep)}
              </span>
              {wallet.id !== MAIN && !gone && (
                <>
                  <button type="button" onClick={() => setAsking("rename")}>
                    Přejmenovat
                  </button>
                  <button type="button" onClick={() => setAsking("remove")}>
                    Odebrat
                  </button>
                </>
              )}
            </div>
            {asking === "rename" && wallet.id !== MAIN && <NameForm key={wallet.id} label="Nový název" button="Uložit" start={wallet.name} onSave={rename} onCancel={() => setAsking(null)} />}
            {asking === "remove" && wallet.id !== MAIN && (
              <div role="alert" className={Panels.confirm}>
                {stuck ? `Nejde odebrat. ${stuck}` : `Opravdu odebrat?${worth(wallet.coins) > 0 ? ` ${coinsText(wallet.coins, ep)} se přesune do U sebe.` : ""}`}
                {!stuck && (
                  <button type="button" onClick={remove}>
                    Ano
                  </button>
                )}
                <button type="button" onClick={() => setAsking(null)}>
                  {stuck ? "Rozumím" : "Ne"}
                </button>
              </div>
            )}
            <form className={Styles.form} onSubmit={save}>
              <div className={Panels.actions}>
                {Object.entries(KINDS)
                  .filter(([k]) => k !== "move" || others.length || kind === "move")
                  .map(([k, label]) => (
                    <button key={k} type="button" aria-pressed={k === kind} disabled={k === "move" && !others.length} onClick={() => pickKind(k)}>
                      {label}
                    </button>
                  ))}
              </div>
              <div className={Styles.amounts} style={{ "--coins": boxes.length }}>
                {boxes.map((c) => (
                  <label key={c}>
                    {coinName(c, ep)}
                    <input
                      ref={c === "gp" ? first : undefined}
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="0"
                      maxLength={6}
                      value={form.amounts[c] ?? ""}
                      onChange={(e) => edit({ amounts: { ...form.amounts, [c]: e.target.value } })}
                    />
                  </label>
                ))}
              </div>
              {kind === "move" && (
                <div className={Panels.actions}>
                  <label className={Styles.target}>
                    Kam{" "}
                    <select value={exists(target) ? target : ""} onChange={(e) => pickTarget(e.target.value)}>
                      {!exists(target) && <option value="">vyber</option>}
                      {others.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" disabled={!worth(wallet.coins)} onClick={() => edit({ amounts: Object.fromEntries(COINS.filter((c) => wallet.coins[c]).map((c) => [c, String(wallet.coins[c])])) })}>
                    Všechno
                  </button>
                </div>
              )}
              <label>
                Za co
                <input className={Styles.note} autoComplete="off" placeholder="nemusíš vyplnit" maxLength={80} value={form.note} onChange={(e) => edit({ note: e.target.value })} />
              </label>
              <div role="status" className={Styles.text}>
                {already && "Tahle změna už je uložená."}
                {!already && planned.parts?.map(({ wallet: id, delta }) => {
                  const changed = wallets.find((w) => w.id === id);
                  return (
                    <div key={id}>
                      {kind === "move" && `${changed.name}: `}
                      {previewOf(changed, delta, ep)}
                    </div>
                  );
                })}
                {!already && typed.length > 0 && planned.problem}
              </div>
              {problem && (
                <p role="alert" className={Panels.error}>
                  {problem}
                </p>
              )}
              <div className={Panels.actions}>
                {already ? (
                  <button type="button" className={Panels.main} onClick={another}>
                    Další
                  </button>
                ) : (
                  <button type="submit" className={Panels.main} disabled={saving || !planned.parts}>
                    {saving ? "Ukládám…" : KINDS[kind]}
                  </button>
                )}
              </div>
            </form>
            <History values={values} wallets={wallets} log={log} ep={ep} onUndo={(id) => send(undo(id), (after) => !booked(after, id))} />
          </>
        )}
      </div>
    </Panel>
  );
}
