import Frame from "../ui/Frame.jsx";
import { readHp } from "../state/hp.js";
import { Text, Tick, Labelled } from "./parts.jsx";

export function HitPointsSection(p) {
  const [current, temp, max] = p.section.fields;
  const { mod } = readHp(p.values);
  const change = p.onHp && (
    <button type="button" className="sheet-mini sheet-corner" aria-label="Zranění a léčení" title="Zranění a léčení" onClick={p.onHp}>
      ±
    </button>
  );
  return (
    <Frame title={p.section.title} fill corner={change}>
      <Labelled p={{ ...p, section: { props: { labels: { [current]: "Current" } } } }} id={current}>
        <Text p={p} id={current} className="sheet-big sheet-huge" />
      </Labelled>
      <div className="sheet-row">
        <Labelled p={{ ...p, section: { props: { labels: { [temp]: "Temp" } } } }} id={temp}>
          <Text p={p} id={temp} className="sheet-mid" />
        </Labelled>
        <Labelled p={{ ...p, section: { props: { labels: { [max]: "Max" } } } }} id={max}>
          <span className={mod ? "sheet-hp-max" : undefined}>
            <Text p={p} id={max} className="sheet-mid" />
            {mod !== 0 && <small>{mod > 0 ? `+${mod}` : `−${-mod}`}</small>}
          </span>
        </Labelled>
      </div>
    </Frame>
  );
}

export function HitDiceSection(p) {
  const [dice, total] = p.section.fields;
  const labels = { section: { props: { labels: { [dice]: "Dice", [total]: "Max" } } } };
  return (
    <Frame title={p.section.title} fill>
      <div className="sheet-row">
        <Labelled p={{ ...p, ...labels }} id={dice}>
          <Text p={p} id={dice} className="sheet-mid" />
        </Labelled>
        <Labelled p={{ ...p, ...labels }} id={total}>
          <Text p={p} id={total} className="sheet-mid" />
        </Labelled>
      </div>
    </Frame>
  );
}

export function DeathSavesSection(p) {
  const row = (kind, label) => (
    <div className="sheet-row sheet-saves">
      <span className="sheet-label sheet-grow">{label}</span>
      {[1, 2, 3].map((i) => (
        <Tick key={i} p={p} id={`deathSavesCheckbox${kind}${i}`} label={`${label} ${i}`} />
      ))}
    </div>
  );
  return (
    <Frame title={p.section.title} fill>
      {row("Success", "Successes")}
      {row("Failure", "Failures")}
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
