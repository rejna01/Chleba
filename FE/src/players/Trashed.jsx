import { useState } from "react";
import { Link } from "react-router-dom";
import Styles from "./Players.module.css";
import { homeLink } from "./address.js";
import { ask, characterPath } from "./api.js";

// In place of the sheet of a deleted character.
export default function Trashed({ id, name, onRestored }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const restore = async () => {
    setSaving(true);
    const r = await ask("POST", `${characterPath(id)}/restore`);
    setSaving(false);
    if (r.ok) onRestored();
    else setError(r.error);
  };
  return (
    <main className={Styles.page}>
      <h1>{name}</h1>
      <p>Tahle postava je v koši. Nic z ní se neztratilo.</p>
      <div className={Styles.row}>
        <button type="button" className={Styles.main} disabled={saving} onClick={restore}>
          Obnovit
        </button>
        <Link to={homeLink()}>Postavy</Link>
      </div>
      {error && (
        <p role="alert" className={Styles.error}>
          {error}
        </p>
      )}
    </main>
  );
}
