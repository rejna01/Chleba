import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Styles from "./Players.module.css";
import { NewForm, TextForm } from "./Forms.jsx";
import { addressFrom, openLink, playerLink, rememberPlayer, suggestAddress } from "./address.js";
import { ask, characterPath, listedPath, playerPath } from "./api.js";

const plain = (text) => text.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();

function About({ c }) {
  return (
    <>
      <b>{c.label || c.name}</b>
      <small>{[c.label && c.name, c.classAndLevel, c.id.trim()].filter(Boolean).join(" · ")}</small>
    </>
  );
}

export default function PlayerPage() {
  const { name } = useParams();
  return <PlayerList key={name} name={name} />; // another player starts anew
}

function PlayerList({ name }) {
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(null); // { id, form?: "rename" | "delete" } of the line with its menu
  const [form, setForm] = useState(null); // { kind: "add" | "how" | "new", start? }
  const busy = useRef(false); // a second click before the answer
  const changes = useRef(0); // a load that overlapped a change is old

  const show = useCallback((r) => {
    if (r.ok) {
      setList(r.data);
      setMissing(false);
      rememberPlayer(r.data.name);
    } else if (r.data?.missing) setMissing(true);
  }, []);
  const load = useCallback(() => {
    const before = changes.current;
    ask("GET", playerPath(name)).then((r) => {
      if (before !== changes.current || busy.current) return;
      show(r);
      setError(r.ok || r.data?.missing ? "" : r.error);
    });
  }, [name, show]);
  useEffect(() => {
    load();
    const again = () => document.visibilityState === "visible" && load(); // changed on the phone meanwhile
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [load]);

  // One change at a time. Resolves to the answer; a failed one loads what is really stored.
  const send = async (method, path, body) => {
    if (busy.current) return { ok: false };
    busy.current = true;
    changes.current++;
    setSaving(true);
    setError("");
    const r = await ask(method, path, body);
    const isList = r.ok && r.data.characters;
    const now = isList ? r : await ask("GET", playerPath(name));
    busy.current = false;
    setSaving(false);
    show(now);
    if (!r.ok) setError(r.error);
    else if (!now.ok) setError(now.error);
    return r;
  };
  const done = (r) => {
    if (!r.ok) return;
    setOpen(null);
    setForm(null);
  };
  const add = async (text) => {
    const id = addressFrom(text);
    const r = await send("POST", `${playerPath(name)}/characters`, { id });
    if (r.data?.missing) setForm({ kind: "add", unknown: id });
    else done(r);
  };
  const create = async (what) => {
    const r = await send("POST", `${playerPath(name)}/characters`, what);
    if (r.ok) navigate(openLink(what.id, r.data.newSheet));
  };

  const problem = error && (
    <p role="alert" className={Styles.error}>
      {error}
    </p>
  );

  if (!list) {
    return (
      <main className={Styles.page}>
        <h1>{name}</h1>
        {missing ? (
          <div className={Styles.form} inert={saving}>
            <p>Hráč {name} ještě neexistuje. Založit?</p>
            <div className={Styles.row}>
              <button type="button" className={Styles.main} onClick={() => send("POST", playerPath(name))}>
                Založit
              </button>
              <Link to="/?jiny">Napsat jiné jméno</Link>
            </div>
          </div>
        ) : error ? (
          <div className={Styles.row}>
            <button type="button" onClick={load}>
              Zkusit znovu
            </button>
            <Link to="/?jiny">Napsat jiné jméno</Link>
          </div>
        ) : (
          <p>Načítám…</p>
        )}
        {problem}
      </main>
    );
  }

  return (
    <main className={Styles.page}>
      <div className={Styles.row}>
        <h1 className={Styles.grow}>{list.name}: postavy</h1>
        <Link to="/?jiny">Jiný hráč</Link>
      </div>
      {problem}
      <div inert={saving} aria-busy={saving}>
        {list.characters.length === 0 && <p>Zatím tu nic není. Přidej postavu, kterou už máš, nebo vytvoř novou.</p>}
        <ul className={Styles.list}>
          {list.characters.map((c, i) => (
            <li key={c.id}>
              <div className={Styles.line}>
                <Link className={Styles.open} to={openLink(c.id, list.newSheet)}>
                  <About c={c} />
                </Link>
                <button type="button" aria-label={`Možnosti: ${c.label || c.name}`} aria-expanded={open?.id === c.id} onClick={() => setOpen(open?.id === c.id ? null : { id: c.id })}>
                  ⋯
                </button>
              </div>
              {open?.id === c.id && !open.form && (
                <div className={Styles.row}>
                  <button type="button" onClick={() => setOpen({ id: c.id, form: "rename" })}>
                    Přejmenovat
                  </button>
                  <button type="button" disabled={i === 0} onClick={() => send("PUT", listedPath(name, c.id), { move: -1 })}>
                    Nahoru
                  </button>
                  <button type="button" disabled={i === list.characters.length - 1} onClick={() => send("PUT", listedPath(name, c.id), { move: 1 })}>
                    Dolů
                  </button>
                  <button type="button" onClick={async () => done(await send("DELETE", listedPath(name, c.id)))}>
                    Odebrat ze seznamu
                  </button>
                  <button type="button" className={Styles.danger} onClick={() => setOpen({ id: c.id, form: "delete" })}>
                    Smazat postavu
                  </button>
                </div>
              )}
              {open?.id === c.id && open.form === "rename" && (
                <TextForm
                  label="Název v seznamu"
                  hint="Změní se jen tady. Deník a adresa zůstanou stejné, prázdné vrátí jméno postavy."
                  button="Uložit"
                  start={c.label}
                  placeholder={c.name}
                  maxLength={40}
                  ready={() => true}
                  onSend={async (label) => done(await send("PUT", listedPath(name, c.id), { label }))}
                  onCancel={() => setOpen(null)}
                />
              )}
              {open?.id === c.id && open.form === "delete" && (
                <TextForm
                  label={`Pro smazání napiš jméno: ${c.name}`}
                  hint="Zmizí všem hráčům i DM. Dole v koši se dá obnovit."
                  button="Smazat"
                  maxLength={undefined}
                  danger
                  ready={(text) => plain(text) === plain(c.name)}
                  onSend={async (confirm) => done(await send("POST", `${characterPath(c.id)}/trash`, { confirm }))}
                  onCancel={() => setOpen(null)}
                />
              )}
            </li>
          ))}
        </ul>

        {!form && (
          <div className={Styles.row}>
            <button type="button" onClick={() => setForm({ kind: "add" })}>
              + Přidat postavu
            </button>
            <button type="button" onClick={() => setForm({ kind: "how" })}>
              + Nová postava
            </button>
          </div>
        )}
        {form?.kind === "add" && (
          <TextForm label="Adresa postavy" hint={`To, co je v adrese za ${window.location.host}/`} button="Přidat" placeholder="Třeba Obr" onSend={add} onCancel={() => setForm(null)} />
        )}
        {form?.unknown && (
          <button type="button" onClick={() => setForm({ kind: "how", start: suggestAddress(form.unknown) })}>
            Vytvořit novou postavu na téhle adrese
          </button>
        )}
        {form?.kind === "how" && (
          <div className={Styles.form}>
            <div className={Styles.row}>
              <button type="button" autoFocus onClick={() => navigate(`${playerLink(name)}/nova`, { state: form.start ? { id: form.start } : null })}>
                Krok za krokem
              </button>
              <button type="button" onClick={() => setForm({ kind: "new", start: form.start })}>
                Prázdný deník
              </button>
              <button type="button" onClick={() => setForm(null)}>
                Zrušit
              </button>
            </div>
            <small>Krok za krokem vybereš class, species a další, a čísla pro level 1 se doplní sama.</small>
          </div>
        )}
        {form?.kind === "new" && <NewForm start={form.start} onSend={create} onCancel={() => setForm(null)} />}

        {list.suggestions.length > 0 && (
          <section>
            <h2>Nejsou to taky tvoje?</h2>
            <ul className={Styles.list}>
              {list.suggestions.map((c) => (
                <li key={c.id} className={Styles.line}>
                  <span className={Styles.open}>
                    <About c={c} />
                  </span>
                  <button type="button" aria-label={`Přidat: ${c.name}`} onClick={() => send("POST", `${playerPath(name)}/characters`, { id: c.id })}>
                    Přidat
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <label className={Styles.check}>
          <input type="checkbox" checked={list.newSheet} onChange={(e) => send("PUT", playerPath(name), { newSheet: e.target.checked })} /> Otevírat v novém deníku
        </label>

        {list.trashed.length > 0 && (
          <details>
            <summary>Koš ({list.trashed.length})</summary>
            <ul className={Styles.list}>
              {list.trashed.map((c) => (
                <li key={c.id} className={Styles.line}>
                  <span className={Styles.open}>
                    <About c={c} />
                  </span>
                  <button type="button" aria-label={`Obnovit: ${c.name}`} onClick={() => send("POST", `${characterPath(c.id)}/restore`)}>
                    Obnovit
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </main>
  );
}
