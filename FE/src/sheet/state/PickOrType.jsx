import { useState } from "react";

const OWN = "own:"; // no condition or spell is called this

// "+ …" that opens a choice from `options` or an own name. The button confirms it: arrows in
// a closed list would otherwise add everything they pass.
export default function PickOrType({ open, label, options, ownLabel, confirm, note, onPick }) {
  const [shown, setShown] = useState(false);
  const [picked, setPicked] = useState("");
  const [own, setOwn] = useState("");
  if (!shown)
    return (
      <button type="button" className="sheet-add" onClick={() => setShown(true)}>
        {open}
      </button>
    );
  const typing = picked === OWN || !options.length;
  const name = typing ? own.trim() : picked;
  const close = () => {
    setShown(false);
    setPicked("");
    setOwn("");
  };
  return (
    <form
      className="sheet-pick"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name) return;
        onPick(name);
        close();
      }}
    >
      {options.length > 0 && (
        <select autoFocus aria-label={label} value={picked} onChange={(e) => setPicked(e.target.value)}>
          <option value="" disabled>
            Vyber…
          </option>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
          <option value={OWN}>{ownLabel}</option>
        </select>
      )}
      {typing && <input autoFocus aria-label={ownLabel} placeholder={ownLabel} maxLength={60} value={own} onChange={(e) => setOwn(e.target.value)} />}
      <button type="submit" className="sheet-add" disabled={!name}>
        {confirm}
      </button>
      <button type="button" className="sheet-add" onClick={close}>
        Zrušit
      </button>
      {note && <small>{note}</small>}
    </form>
  );
}
