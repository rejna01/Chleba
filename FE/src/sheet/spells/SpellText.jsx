import Entries from "../rules/Entries.jsx";
import RulesState from "../rules/RulesState.jsx";
import Tip from "../../dnd/tooltips/Tooltip.module.css";
import { levelText, SCHOOLS, spellDetails } from "./details.js";
import { useSpellText } from "./useSpellText.js";

const COMPONENTS = { v: "V", s: "S", m: "M" };
const materialText = (m) => (typeof m === "string" ? m : m?.text);

// The facts about a spell, as its window and tooltip have them.
export function SpellFacts({ spell }) {
  const { castingTime, range, concentration, ritual, notes } = spellDetails(spell);
  const { components = {} } = spell;
  const material = materialText(components.m);
  return (
    <p>
      {[levelText(spell.level), SCHOOLS[spell.school], ritual && "Ritual"].filter(Boolean).join(" · ")}
      <br />
      {[castingTime, range, concentration && "Concentration", notes].filter(Boolean).join(" · ")}
      <br />
      {Object.keys(COMPONENTS).filter((c) => components[c]).map((c) => COMPONENTS[c]).join(" ")}
      {material && ` (${material})`}
    </p>
  );
}

// The rules text of a spell that is open.
export default function SpellText({ spell }) {
  const { entries, state, retry } = useSpellText(spell);
  if (state === "ready") return <Entries entries={entries} />;
  if (state === "unknown") return <p>{spell.name} není v datech pravidel.</p>;
  return <RulesState rules={{ state, retry }} />;
}

// The tooltip of a spell whose text isn't in the journal and has to be loaded.
export function SpellTip({ spell }) {
  return (
    <div className={Tip.card}>
      <div className={Tip.header}>
        <h2 className={Tip.name}>{spell.name}</h2>
        <span className={Tip.level}>{spell.source}</span>
      </div>
      <SpellFacts spell={spell} />
      <SpellText spell={spell} />
    </div>
  );
}
