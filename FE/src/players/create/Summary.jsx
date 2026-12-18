import { useRef, useState } from "react";
import Page from "../Players.module.css";
import Styles from "./Create.module.css";
import { ABILITIES, SKILL_LABELS, profId, saveId } from "../../sheet/abilities.js";
import Entries from "../../sheet/rules/Entries.jsx";

const signed = (text) => (/^\d/.test(text) ? `+${text}` : text);

// The equipment to read and copy. The inventory is the player's: nothing is written there.
function Equipment({ parts }) {
  const text = useRef(null);
  const [said, setSaid] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text.current.innerText);
      setSaid("Zkopírováno.");
    } catch {
      const range = document.createRange();
      range.selectNodeContents(text.current);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      setSaid("Kopírování nejde, text je označený. Zkopíruj ho ručně.");
    }
  };
  return (
    <details className={Styles.group}>
      <summary>Starting equipment</summary>
      <p className={Styles.note}>Do inventáře se nic nezapíše. Co si vybereš, si tam přidej v deníku.</p>
      <div ref={text}>
        {parts.map(([name, entries]) => (
          <div key={name}>
            <b>{name}</b>
            <Entries entries={entries} />
          </div>
        ))}
      </div>
      <div className={Page.row}>
        <button type="button" onClick={copy}>
          Zkopírovat
        </button>
        <span role="status">{said}</span>
      </div>
    </details>
  );
}

export default function Summary({ made, data }) {
  const { fields: f, skipped, todo } = made;
  const marked = (ids, labels) => ids.filter((id) => f[profId(id)]).map((id) => `${labels(id)}${f[saveId(id)] || f[id] ? ` ${signed(f[saveId(id)] ?? f[id])}` : ""}`).join(", ");
  const abilities = ABILITIES.map((a) => a.id);
  const lines = [
    ["Class", f.classAndLevel],
    ["HP", f.currentHitPointsMaximum && `${f.currentHitPointsMaximum} (Hit Dice ${f.totalHitDice})`],
    ["Proficiency Bonus", f.proeficiencyBonus],
    ["Saving Throws", marked(abilities, (id) => id.slice(0, 3).toUpperCase())],
    ["Skills", ABILITIES.flatMap((a) => a.skills).filter((id) => f[profId(id)]).map((id) => `${SKILL_LABELS[id]}${f[id] ? ` ${signed(f[id])}` : ""}`).join(", ")],
    ["Initiative", f.initiative && signed(f.initiative)],
    ["Passive Perception", f.passiveWisdom],
    ["Speed", f.Speed],
    ["Spells", f.spellcastingAbility && [f.spellcastingAbility, f.spellSaveDC && `DC ${f.spellSaveDC}`, f.spellAttackBonus && `útok ${signed(f.spellAttackBonus)}`].filter(Boolean).join(", ")],
    ["Features", f.featuresAndTraits],
  ].filter(([, value]) => value);
  const equipment = [
    data.detail?.start?.equipment && [data.detail.name, data.detail.start.equipment],
    data.background?.equipment && [data.background.name, [data.background.equipment]],
  ].filter(Boolean);
  return (
    <>
      <dl className={Styles.summary}>
        {lines.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {skipped.length > 0 && (
        <p>
          <b>Vynecháno:</b> {skipped.join(", ")}. Můžeš to doplnit v deníku.
        </p>
      )}
      {todo.length > 0 && (
        <>
          <p>
            <b>Doplň v deníku:</b>
          </p>
          <ul className={Styles.todo}>
            {todo.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </>
      )}
      {equipment.length > 0 && <Equipment parts={equipment} />}
    </>
  );
}
