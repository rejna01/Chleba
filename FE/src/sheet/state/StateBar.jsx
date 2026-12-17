import Styles from "./State.module.css";
import { readForms } from "../forms/stored.js";
import { readConcentration, readConditions, readExhaustion } from "./conditions.js";

// What is active now, under the page tabs on every page.
export default function StateBar({ values, onOpen, onForm }) {
  const level = readExhaustion(values);
  const { on, spell } = readConcentration(values);
  const active = [...readConditions(values).map((c) => c.n), ...(level ? [`Exhaustion ${level}`] : []), ...(on ? [`◉ ${spell || "Koncentrace"}`] : [])];
  const { form } = readForms(values._wildShape);
  if (!active.length && !form) return null;
  return (
    <div className={Styles.bar}>
      {form && (
        <button type="button" title="Co forma umí" onClick={onForm}>
          {form.kind === "star" ? "✦" : "🐺"} {form.name}
          {form.max && ` ${form.hp}/${form.max}`}
        </button>
      )}
      {active.length > 0 && (
        <button type="button" title="Co to znamená" onClick={onOpen}>
          {active.join(" · ")}
        </button>
      )}
    </div>
  );
}
