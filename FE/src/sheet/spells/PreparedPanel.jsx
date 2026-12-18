import Panel from "../ui/Panel.jsx";
import Panels from "../ViewsPanel.module.css";

// What stands behind "Prepared 10 / 9". `count` from preparedCount.
export default function PreparedPanel({ count, onClose }) {
  const { counted, always, limit } = count;
  return (
    <Panel title={`Prepared ${counted.length} / ${limit}`} onClose={onClose}>
      <h3>Počítají se</h3>
      {counted.length ? (
        <ul>
          {counted.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      ) : (
        <p className={Panels.note}>Zatím žádné.</p>
      )}
      {always.length > 0 && (
        <>
          <h3>Vždy připravené, nepočítají se</h3>
          <ul>
            {always.map(({ name, from }) => (
              <li key={name}>
                {name} ({from})
              </li>
            ))}
          </ul>
        </>
      )}
      <p className={Panels.note}>Jestli se kouzlo počítá, změníš u něj přes ✦.</p>
    </Panel>
  );
}
