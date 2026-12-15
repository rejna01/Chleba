import Frame from "../ui/Frame.jsx";
import { ABILITIES, bonusId, saveId, profId, SKILL_LABELS } from "../abilities.js";
import { Text, Tick } from "./parts.jsx";

// 2024 style: modifier in a circle with the score beside it, then the saving throw and the
// ability's skills, each with its proficiency mark (click = proficient, double = expertise).
export function AbilitySection(p) {
  const id = p.section.props.ability;
  const a = ABILITIES.find((x) => x.id === id);
  const row = (key, label, mark) => (
    <div key={key} className="sheet-row sheet-skill">
      <Tick p={p} id={mark} label={label} />
      <Text p={p} id={key} className="sheet-number sheet-skill-value" />
      <span className="sheet-grow">{label}</span>
    </div>
  );
  return (
    <Frame title={p.section.title}>
      <div className="sheet-ability-score">
        <div className="sheet-ability-mod">
          <Text p={p} id={bonusId(id)} />
        </div>
        <label className="sheet-ability-raw">
          <span className="sheet-label">Score</span>
          <Text p={p} id={id} className="sheet-number" />
        </label>
      </div>
      {row(saveId(id), "Saving Throw", profId(id))}
      {a.skills.map((s) => row(s, SKILL_LABELS[s], profId(s)))}
    </Frame>
  );
}

// 2014 style: the modifier big in the box, the score in an oval below it.
export function AbilityCompactSection(p) {
  const id = p.section.props.ability;
  return (
    <Frame title={p.section.title} variant="ability" fill>
      <div className="sheet-ability-compact">
        <div className="sheet-ability-mod">
          <Text p={p} id={bonusId(id)} />
        </div>
        <div className="sheet-ability-oval">
          <Text p={p} id={id} className="sheet-number" />
        </div>
      </div>
    </Frame>
  );
}
