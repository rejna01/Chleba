import { useState } from "react";
import Frame from "../ui/Frame.jsx";
import { listSlots } from "../values.js";
import { Text, Tick, Labelled } from "./parts.jsx";

export function HitPointsSection(p) {
  const [current, temp, max] = p.section.fields;
  return (
    <Frame title={p.section.title}>
      <Labelled p={{ ...p, section: { props: { labels: { [current]: "Current" } } } }} id={current}>
        <Text p={p} id={current} className="sheet-big" />
      </Labelled>
      <div className="sheet-row">
        <Labelled p={{ ...p, section: { props: { labels: { [temp]: "Temp" } } } }} id={temp} />
        <Labelled p={{ ...p, section: { props: { labels: { [max]: "Max" } } } }} id={max} />
      </div>
    </Frame>
  );
}

export function HitDiceSection(p) {
  const [dice, total] = p.section.fields;
  const labels = { section: { props: { labels: { [dice]: "Dice", [total]: "Max" } } } };
  return (
    <Frame title={p.section.title}>
      <Labelled p={{ ...p, ...labels }} id={dice} />
      <Labelled p={{ ...p, ...labels }} id={total} />
    </Frame>
  );
}

export function DeathSavesSection(p) {
  const row = (kind, label) => (
    <div className="sheet-row">
      <span className="sheet-label sheet-grow">{label}</span>
      {[1, 2, 3].map((i) => (
        <Tick key={i} p={p} id={`deathSavesCheckbox${kind}${i}`} label={`${label} ${i}`} />
      ))}
    </div>
  );
  return (
    <Frame title={p.section.title}>
      {row("Success", "Successes")}
      {row("Failure", "Failures")}
    </Frame>
  );
}

export function WeaponsSection(p) {
  const [extra, setExtra] = useState(0);
  const rows = listSlots(p.values, ["weaponName", "weaponAttackBonus", "weaponDamage", "weaponNotes"], p.section.props?.minRows ?? 3);
  const all = [...rows, ...Array.from({ length: extra }, (_, i) => rows.length + i + 1)];
  return (
    <Frame title={p.section.title}>
      <table className="sheet-table">
        <colgroup>
          <col style={{ width: "32%" }} />
          <col style={{ width: "16%" }} />
          <col style={{ width: "24%" }} />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th>Name</th>
            <th>Atk Bonus / DC</th>
            <th>Damage &amp; Type</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          {all.map((i) => (
            <tr key={i}>
              <td><Text p={p} id={`weaponName${i}`} tooltips /></td>
              <td><Text p={p} id={`weaponAttackBonus${i}`} /></td>
              <td><Text p={p} id={`weaponDamage${i}`} /></td>
              <td><Text p={p} id={`weaponNotes${i}`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {p.editable && (
        <button type="button" className="sheet-add" onClick={() => setExtra((n) => n + 1)}>
          + row
        </button>
      )}
    </Frame>
  );
}

export function TrainingSection(p) {
  const [light, medium, heavy, shields, weapons, tools] = p.section.fields;
  const armor = [
    [light, "Light"],
    [medium, "Medium"],
    [heavy, "Heavy"],
    [shields, "Shields"],
  ];
  return (
    <Frame title={p.section.title}>
      <div className="sheet-row sheet-wrap">
        <span className="sheet-label">Armor Training</span>
        {armor.map(([id, label]) => (
          <span key={id} className="sheet-row">
            <Tick p={p} id={id} label={label} />
            <span>{label}</span>
          </span>
        ))}
      </div>
      <span className="sheet-label">Weapons</span>
      <Text p={p} id={weapons} />
      <span className="sheet-label">Tools</span>
      <Text p={p} id={tools} />
    </Frame>
  );
}
