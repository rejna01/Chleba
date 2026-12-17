import Styles from "../state/State.module.css";
import { leaveForm } from "./forms.js";

// The reminder that something ended the form. Nothing ends by itself.
export default function FormAlert({ form, reason, editable, onState, onKeep }) {
  return (
    <div role="alert" className={Styles.alert}>
      <div>
        <span>
          <b>Forma končí</b> ({reason}) · {form.name}
        </span>
        {editable && (
          <button type="button" onClick={() => onState(leaveForm())}>
            {form.kind === "star" ? "Ukončit" : "Vrátit se"}
          </button>
        )}
        <button type="button" onClick={onKeep}>
          {editable ? "Nechat" : "Zavřít"}
        </button>
      </div>
    </div>
  );
}
