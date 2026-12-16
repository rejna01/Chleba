import Styles from "./State.module.css";
import { saveId } from "../abilities.js";
import { endConcentration } from "./conditions.js";
import { saveDc } from "./hp.js";

// The reminder of concentration after a hit. Nothing ends by itself.
export default function ConcentrationAlert({ reminders, values, old2014, editable, onState, onAnswer }) {
  if (!reminders.length) return null;
  const save = String(values[saveId("constitution")] ?? "").trim();
  const end = () => onState(endConcentration());
  return (
    <div role="alert" className={Styles.alert}>
      {reminders.map((r) => (
        <div key={r.id}>
          <span>
            {r.ends ? (
              <>
                <b>Koncentrace končí</b> ({r.ends}) · {r.spell || "kouzlo"}
              </>
            ) : (
              <>
                <b>Hoď na koncentraci! DC {saveDc(r.damage, old2014)}</b> · {r.spell || "kouzlo"}
                {save && ` · Con save ${save}`}
              </>
            )}
          </span>
          {editable && (
            <button type="button" onClick={end}>
              {r.ends ? "Ukončit" : "Ztratil"}
            </button>
          )}
          <button type="button" onClick={() => onAnswer(r.id)}>
            {r.ends ? "Nechat" : editable ? "Udržel" : "Zavřít"}
          </button>
        </div>
      ))}
    </div>
  );
}
