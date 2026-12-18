import Styles from "./State.module.css";
import { barLine } from "../emanations/emanations.js";
import { readForms } from "../forms/stored.js";
import { readConcentration, readConditions, readExhaustion } from "./conditions.js";

// What is active now, under the page tabs on every page.
export default function StateBar({ values, auras, onOpen, onForm, onAuras }) {
  const level = readExhaustion(values);
  const { on, spell } = readConcentration(values);
  const range = auras.find((a) => a.runs === "spell")?.range;
  const active = [...readConditions(values).map((c) => c.n), ...(level ? [`Exhaustion ${level}`] : []), ...(on ? [`◉ ${[spell || "Koncentrace", range].filter(Boolean).join(" · ")}`] : [])];
  const running = barLine(auras);
  const { form } = readForms(values._wildShape);
  if (!active.length && !form && !running) return null;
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
      {running && (
        <button type="button" title="Emanations" onClick={onAuras}>
          {running}
        </button>
      )}
    </div>
  );
}
