import Panels from "../ViewsPanel.module.css";

// What a rules window shows until the data is there.
export default function RulesState({ rules }) {
  if (rules.state === "loading") return <p className={Panels.note}>Načítám…</p>;
  if (rules.state === "missing") return <p className={Panels.note}>Data pravidel nejsou nahraná.</p>;
  return (
    <p className={Panels.note}>
      Data pravidel se nepodařilo načíst.{" "}
      <button type="button" onClick={rules.retry}>
        Zkusit znovu
      </button>
    </p>
  );
}
