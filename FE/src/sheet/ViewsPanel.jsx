import { useEffect, useRef, useState } from "react";
import Styles from "./ViewsPanel.module.css";
import {
  LOOK_NAMES,
  lookName,
  openDefault,
  pickView,
  renameView,
  duplicateView,
  deleteView,
  changeView,
  restoreVersion,
} from "./views.js";

const NEW_FROM = [
  ["phb2014", "PHB 2014"],
  ["phb2024", "PHB 2024"],
  ["cards", "Deník"],
];
const now = () => new Date().toISOString();

const dateText = (savedAt) => {
  const date = new Date(savedAt);
  if (!savedAt || Number.isNaN(date.getTime())) return "Neznámé datum";
  return `Používáno do ${date.toLocaleString("cs-CZ", { dateStyle: "medium", timeStyle: "short" })}`;
};
const pagesText = (n) => (n === 1 ? "1 strana" : n >= 2 && n <= 4 ? `${n} strany` : `${n} stran`);

function History({ view, change }) {
  if (!view.history.length) return <p className={Styles.note}>Zatím žádné starší verze.</p>;
  return (
    <ul className={Styles.history}>
      {view.history.map((v, i) => (
        <li key={`${v.savedAt}:${i}`}>
          <span className={Styles.grow}>
            {dateText(v.savedAt)}
            <small>
              {lookName(v.look)} ·{" "}
              {Array.isArray(v.pages) ? pagesText(v.pages.length) : "výchozí rozložení"}
            </small>
          </span>
          <button type="button" onClick={() => change((s) => restoreVersion(s, view.id, v, now()))}>
            Obnovit
          </button>
        </li>
      ))}
    </ul>
  );
}

function ViewRow({ view, active, last, change }) {
  const [open, setOpen] = useState(null); // "rename" | "history" | "delete"
  const [name, setName] = useState(view.name);
  const toggle = (what) => setOpen(open === what ? null : what);
  const title = view.name || view.id;
  return (
    <li className={Styles.view} data-active={active || undefined}>
      <div className={Styles.row}>
        {open === "rename" ? (
          <form
            className={Styles.row}
            onSubmit={async (e) => {
              e.preventDefault();
              // a failed save keeps the form, so the typed name isn't lost
              if (await change((s) => renameView(s, view.id, name))) setOpen(null);
            }}
          >
            <input
              className={Styles.grow}
              aria-label="Název vzhledu"
              value={name}
              maxLength={60}
              autoFocus
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit">Uložit</button>
          </form>
        ) : (
          <button
            type="button"
            className={Styles.pick}
            aria-current={active || undefined}
            onClick={() => change((s) => pickView(s, view.id))}
          >
            {title}
            <small>
              {lookName(view.look)}
              {active ? " · otevřený" : ""}
            </small>
          </button>
        )}
      </div>
      <div className={Styles.actions}>
        <button
          type="button"
          onClick={() => {
            setName(view.name || "");
            toggle("rename");
          }}
        >
          Přejmenovat
        </button>
        <button type="button" onClick={() => change((s) => duplicateView(s, view.id))}>
          Duplikovat
        </button>
        <button type="button" aria-expanded={open === "history"} onClick={() => toggle("history")}>
          Historie ({view.history.length})
        </button>
        <button type="button" disabled={last} onClick={() => toggle("delete")}>
          Smazat
        </button>
      </div>
      {open === "history" && <History view={view} change={change} />}
      {open === "delete" && !last && (
        <div className={Styles.confirm}>
          <span className={Styles.grow}>Opravdu smazat vzhled „{title}“ i s jeho historií?</span>
          <button type="button" className={Styles.danger} onClick={() => change((s) => deleteView(s, view.id))}>
            Smazat
          </button>
          <button type="button" onClick={() => setOpen(null)}>
            Zrušit
          </button>
        </div>
      )}
    </li>
  );
}

// The character's saved views: open, create, rename, copy, delete, change the style, go back.
export default function ViewsPanel({ state, change, error, onClose }) {
  const ref = useRef(null);
  const [look, setLook] = useState(null);
  const active = state.views.find((v) => v.id === state.active);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  const applyLook = (update) => {
    change(update);
    setLook(null);
  };

  return (
    <dialog
      ref={ref}
      className={Styles.panel}
      aria-label="Vzhledy"
      onCancel={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className={Styles.content}>
        <div className={Styles.row}>
          <h2 className={Styles.grow}>Vzhledy</h2>
          <button type="button" onClick={onClose}>
            Zavřít
          </button>
        </div>
        {error && (
          <p role="alert" className={Styles.error}>
            {error}
          </p>
        )}

        <h3>Uložené vzhledy</h3>
        <ul className={Styles.views}>
          {state.views.map((v) => (
            <ViewRow key={v.id} view={v} active={v.id === state.active} last={state.views.length < 2} change={change} />
          ))}
        </ul>

        <h3>Nový vzhled z</h3>
        <div className={Styles.actions}>
          {NEW_FROM.map(([base, label]) => (
            <button key={base} type="button" onClick={() => change((s) => openDefault(s, base))}>
              {label}
            </button>
          ))}
        </div>

        <h3>Styl otevřeného vzhledu</h3>
        <div className={Styles.actions}>
          {Object.entries(LOOK_NAMES).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={(look || active.look) === id}
              onClick={() => setLook(id === active.look ? null : id)}
            >
              {label}
            </button>
          ))}
        </div>
        {look && look !== active.look && (
          <div className={Styles.confirm}>
            <span className={Styles.grow}>
              Nakreslit „{active.name || active.id}“ ve stylu {LOOK_NAMES[look]}:
            </span>
            <button
              type="button"
              className={Styles.main}
              onClick={() => applyLook((s) => duplicateView(s, active.id, { look }))}
            >
              Uložit jako nový vzhled
            </button>
            <button type="button" onClick={() => applyLook((s) => changeView(s, active.id, { look }, now()))}>
              Změnit tento vzhled
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
