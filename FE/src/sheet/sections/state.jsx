import { useEffect, useRef } from "react";
import LiveStyles from "../../dnd/live/DmToasts.module.css";
import Frame from "../ui/Frame.jsx";
import { ConcentrationControls, ConditionsControls } from "../state/controls.jsx";

// `p.state` is { values, old2014, spells, onText, onState }, see Sheet.jsx.
function StateBox({ p, fields, children }) {
  const box = useRef(null);
  const stored = fields.map((id) => p.rawValues[id]).join("|");
  // layout mode measures boxes again after a "load" inside them
  useEffect(() => {
    box.current?.dispatchEvent(new Event("load"));
  }, [stored]);
  return (
    <Frame title={p.section.title}>
      <div ref={box} className={fields.some((id) => p.flash.has(id)) ? LiveStyles.flash : undefined}>
        {children}
      </div>
    </Frame>
  );
}

export const ConditionsSection = (p) => (
  <StateBox p={p} fields={["_conditions", "_exh"]}>
    <ConditionsControls {...p.state} />
  </StateBox>
);

export const ConcentrationSection = (p) => (
  <StateBox p={p} fields={["_conc"]}>
    <ConcentrationControls {...p.state} />
  </StateBox>
);
