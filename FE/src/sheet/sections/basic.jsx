import Frame from "../ui/Frame.jsx";
import Shield from "../ui/Shield.jsx";
import Portrait from "../fields/Portrait.jsx";
import { Text, Tick, Labelled } from "./parts.jsx";
import { labelOf } from "./labels.js";

export function LabelledSection(p) {
  const wide = p.section.props?.wide || [];
  return (
    <Frame title={p.section.title}>
      <div className="sheet-labelled-grid">
        {p.section.fields.map((id) => (
          <div key={id} className={wide.includes(id) ? "sheet-span-all" : ""}>
            <Labelled p={p} id={id} />
          </div>
        ))}
      </div>
    </Frame>
  );
}

export function StatSection(p) {
  const id = p.section.fields[0];
  const input = <Text p={p} id={id} className="sheet-big" />;
  return (
    <Frame title={p.section.title} variant={p.section.props?.shape}>
      {p.section.props?.shape === "shield" ? <Shield>{input}</Shield> : input}
    </Frame>
  );
}

export function LongtextSection(p) {
  const [main, ...extra] = p.section.fields;
  return (
    <Frame title={p.section.title}>
      <Text p={p} id={main} tooltips />
      {extra.map((id) => (
        <Labelled key={id} p={p} id={id} />
      ))}
    </Frame>
  );
}

export function InspirationSection(p) {
  return (
    <Frame title={p.section.title}>
      <div className="sheet-row sheet-center">
        <Tick p={p} id={p.section.fields[0]} label={p.section.title} />
      </div>
    </Frame>
  );
}

export function PortraitSection(p) {
  const id = p.section.fields[0];
  return (
    <Frame title={p.section.title}>
      <Portrait id={id} value={p.values[id]} editable={p.editable} charId={p.charId} />
    </Frame>
  );
}

export function AttunementSection(p) {
  return (
    <Frame title={p.section.title}>
      {p.section.fields.map((id) => (
        <div key={id} className="sheet-row">
          <span className="sheet-check" data-state={(p.values[id] || "").trim() ? 1 : 0} aria-hidden="true" />
          <Text p={p} id={id} tooltips />
        </div>
      ))}
    </Frame>
  );
}

export function CoinsSection(p) {
  return (
    <Frame title={p.section.title}>
      <div className="sheet-coins">
        {p.section.fields.map((id) => (
          <label key={id} className="sheet-coin">
            <span className="sheet-label">{labelOf(p, id).toUpperCase()}</span>
            <Text p={p} id={id} className="sheet-number" />
          </label>
        ))}
      </div>
    </Frame>
  );
}
