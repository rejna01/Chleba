import Styles from "./State.module.css";
import { readForms } from "../forms/stored.js";
import { readConcentration, readConditions, readExhaustion } from "./conditions.js";

// What is active now, under the page tabs on every page. Of emanations only those switched on: the
// ones that always run would be there forever.
export default function StateBar({ values, auras, onOpen, onForm, onAuras }) {
  const level = readExhaustion(values);
  const { on, spell } = readConcentration(values);
  const range = auras.find((a) => a.runs === "spell")?.range;
  const active = [...readConditions(values).map((c) => c.n), ...(level ? [`Exhaustion ${level}`] : []), ...(on ? [`◉ ${[spell || "Koncentrace", range].filter(Boolean).join(" · ")}`] : [])];
  const running = auras.filter((a) => a.on && (a.runs === "switch" || a.runs === "own"));
  const { form } = readForms(values._wildShape);
  if (!active.length && !form && !running.length) return null;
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
      {running.length > 0 && (
        <button type="button" title="Emanations" onClick={onAuras}>
          {running.map((a) => `◎ ${a.name} ${a.range}`.trim()).join(" · ")}
        </button>
      )}
    </div>
  );
}
