import Styles from "./DmToasts.module.css";
import { TTL_MS } from "./toastQueue.js";

const ICONS = { hp: "🛡", insp: "✨", ds: "💀", item: "🎒", cond: "⚠", conc: "🔮", msg: "" };

export default function DmToasts({ notices, onDismiss }) {
  if (!notices.length) return null;
  return (
    <div className={Styles.stack} role="status" aria-live="polite">
      {notices.map((n) => (
        <div key={n.id} className={`${Styles.toast} ${n.sticky ? Styles.sticky : ""}`}>
          {ICONS[n.kind] ? <span className={Styles.icon}>{ICONS[n.kind]}</span> : null}
          <span className={Styles.text}>{n.text}</span>
          {n.sticky ? (
            <button
              type="button"
              className={Styles.close}
              aria-label="Zavřít"
              onClick={() => onDismiss(n.id)}
            >
              ✕
            </button>
          ) : (
            <span
              key={n.createdAt}
              className={Styles.timer}
              style={{ animationDuration: `${TTL_MS}ms` }}
            />
          )}
        </div>
      ))}
    </div>
  );
}
