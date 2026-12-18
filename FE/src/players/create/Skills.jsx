import Styles from "./Create.module.css";
import { SKILL_LABELS } from "../../sheet/abilities.js";
import { skillChoices, toggleSkill } from "./draft.js";

export default function Skills({ draft, data, onDraft }) {
  const { fixed, groups } = skillChoices(draft, data);
  const from = { species: data.species?.name, background: data.background?.name, cls: data.detail?.name, extra: "Místo skillu, který máš dvakrát" };
  if (!fixed.length && !groups.length) return <p className={Styles.note}>Skills dává class, {draft.edition === "2014" ? "race" : "species"} a background. Nejdřív je vyber.</p>;
  return (
    <>
      {fixed.length > 0 && <p>Máš: {fixed.map((s) => SKILL_LABELS[s]).join(", ")}</p>}
      {groups.map((g) => (
        <fieldset key={g.id} className={Styles.group}>
          <legend>
            {from[g.part]}: vyber {g.count}
            {g.picked.length < g.count && ` (ještě ${g.count - g.picked.length})`}
          </legend>
          <div className={Styles.skills}>
            {g.from.map((s) => (
              <label key={s}>
                <input type="checkbox" checked={g.picked.includes(s)} disabled={!g.picked.includes(s) && g.picked.length >= g.count} onChange={() => onDraft((d) => toggleSkill(d, g, s))} /> {SKILL_LABELS[s]}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </>
  );
}
