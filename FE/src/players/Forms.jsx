import { useEffect, useRef, useState } from "react";
import Styles from "./Players.module.css";
import { isAddress, suggestAddress } from "./address.js";

// One box with a button. `ready(text)`: whether it can be sent.
export function TextForm({ label, hint, button, start = "", placeholder, maxLength, danger, ready = (text) => text.trim(), onSend, onCancel }) {
  const [text, setText] = useState(start);
  const first = useRef(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <form
      className={Styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready(text)) onSend(text);
      }}
    >
      <label>
        {label}
        <input ref={first} autoComplete="off" autoCapitalize="off" placeholder={placeholder} maxLength={maxLength} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {hint && <small>{hint}</small>}
      <div className={Styles.row}>
        <button type="submit" className={danger ? Styles.danger : Styles.main} disabled={!ready(text)}>
          {button}
        </button>
        <button type="button" onClick={onCancel}>
          Zrušit
        </button>
      </div>
    </form>
  );
}

export function NameBoxes({ name, id, onName, onId, nameRef, addressRef }) {
  return (
    <>
      <label>
        Jméno postavy
        <input ref={nameRef} autoComplete="off" maxLength={100} value={name} onChange={(e) => onName(e.target.value)} />
      </label>
      <label>
        Adresa
        <input ref={addressRef} autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={120} value={id} onChange={(e) => onId(e.target.value)} />
      </label>
      <small>
        {window.location.host}/{id || "…"} · jen písmena bez háčků a čárek, číslice, - a _. Později už nejde změnit.
      </small>
    </>
  );
}

// The address follows the name until the player writes their own.
export function NewForm({ start = "", onSend, onCancel }) {
  const [name, setName] = useState("");
  const [own, setOwn] = useState(start || null);
  const first = useRef(null);
  useEffect(() => first.current?.focus(), []);
  const id = own ?? suggestAddress(name);
  const ready = name.trim() && isAddress(id);
  return (
    <form
      className={Styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSend({ id, characterName: name });
      }}
    >
      <NameBoxes name={name} id={id} onName={setName} onId={setOwn} nameRef={first} />
      <div className={Styles.row}>
        <button type="submit" className={Styles.main} disabled={!ready}>
          Vytvořit
        </button>
        <button type="button" onClick={onCancel}>
          Zrušit
        </button>
      </div>
    </form>
  );
}
