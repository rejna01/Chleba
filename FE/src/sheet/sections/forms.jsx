import { useEffect, useRef } from "react";
import Frame from "../ui/Frame.jsx";
import RulesState from "../rules/RulesState.jsx";
import FormsContent from "../forms/FormsContent.jsx";

const code = (source) => source;

// The druid's forms as a box on a page; `p.forms` is listed in Sheet.jsx.
export function WildShapeSection(p) {
  const box = useRef(null);
  const ready = Boolean(p.forms.druid);
  const { picked, rules } = p.resources;
  const stored = p.rawValues._wildShape;
  // layout mode measures boxes again after a "load" inside them
  useEffect(() => {
    box.current?.dispatchEvent(new Event("load"));
  }, [ready, stored, rules.state]);
  return (
    <Frame title={p.section.title}>
      <div ref={box}>
        {ready ? (
          <FormsContent {...p.forms} bookName={code} onAdd={p.onForms} />
        ) : picked && rules.state !== "ready" ? (
          <RulesState rules={rules} />
        ) : (
          <p className="sheet-feature-info">Wild Shape má Druid od levelu 2.</p>
        )}
      </div>
    </Frame>
  );
}
