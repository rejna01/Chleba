import Panels from "../ViewsPanel.module.css";
import Panel from "../ui/Panel.jsx";
import Entries from "../rules/Entries.jsx";
import RulesState from "../rules/RulesState.jsx";
import { readConditions } from "./conditions.js";
import { useRuleTexts } from "./useRuleTexts.js";

// The rules text of a condition or a basic action in the character's edition.
export function RuleText({ name, kind = "conditions", old2014 }) {
  const rules = useRuleTexts();
  if (rules.state !== "ready") return <RulesState rules={rules} />;
  const source = old2014 ? "PHB" : "XPHB";
  const text = rules.texts[kind].find((x) => x.name === name && x.source === source);
  return text ? <Entries entries={text.entries} /> : <p className={Panels.note}>Vlastní stav, v pravidlech není.</p>;
}

export default function ConditionText({ name, values, old2014, onClose }) {
  const own = readConditions(values).filter((c) => c.n === name);
  return (
    <Panel title={name} onClose={onClose}>
      {own.filter((c) => c.t).map((c, i) => <p key={i}>{c.t}</p>)}
      {own.some((c) => c.w) && <p className={Panels.note}>Způsobila ji zbraň: {own.find((c) => c.w).w}</p>}
      <RuleText name={name} old2014={old2014} />
    </Panel>
  );
}
