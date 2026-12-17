import Cheat from "../cheat/Cheat.module.css";
import Entries from "../rules/Entries.jsx";
import RulesState from "../rules/RulesState.jsx";
import Statblock from "../rules/Statblock.jsx";
import { leaveForm, switchStar } from "./forms.js";

// The tab of the cheat sheet with the form the druid is in.
export default function FormTab({ form, block, druid, onState, onForms }) {
  const star = druid?.stars.find((s) => s.name === form.name);
  const others = druid?.switching ? druid.stars.filter((s) => s.name !== form.name) : [];
  return (
    <>
      <div className={Cheat.actions}>
        {onState && (
          <button type="button" onClick={() => onState(leaveForm())}>
            {form.kind === "star" ? "Ukončit" : "Vrátit se"}
          </button>
        )}
        {onForms && (
          <button type="button" onClick={onForms}>
            Jiná forma
          </button>
        )}
      </div>
      {form.kind === "star" ? (
        <>
          {star ? <Entries entries={star.entries} /> : <p>Text souhvězdí není v datech pravidel.</p>}
          {onState && others.length > 0 && (
            <div className={Cheat.actions}>
              Na začátku tahu můžeš změnit na:
              {others.map((s) => (
                <button key={s.name} type="button" onClick={() => onState(switchStar(s.name))}>
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </>
      ) : block.statblock ? (
        <Statblock s={block.statblock} />
      ) : block.state === "unknown" ? (
        <p>{form.name} není v datech pravidel.</p>
      ) : (
        <RulesState rules={block} />
      )}
      {form.kind === "beast" && <p>Tvoje INT, WIS, CHA a proficiencies jsou už započítané. Čísla v deníku zůstávají tvoje.</p>}
    </>
  );
}
