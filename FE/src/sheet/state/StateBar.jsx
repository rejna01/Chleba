import Styles from "./State.module.css";
import { readConcentration, readConditions, readExhaustion } from "./conditions.js";

// What is active now, under the page tabs on every page.
export default function StateBar({ values, onOpen }) {
  const level = readExhaustion(values);
  const { on, spell } = readConcentration(values);
  const active = [...readConditions(values).map((c) => c.n), ...(level ? [`Exhaustion ${level}`] : []), ...(on ? [`◉ ${spell || "Koncentrace"}`] : [])];
  if (!active.length) return null;
  return (
    <div className={Styles.bar}>
      <button type="button" title="Co to znamená" onClick={onOpen}>
        {active.join(" · ")}
      </button>
    </div>
  );
}
