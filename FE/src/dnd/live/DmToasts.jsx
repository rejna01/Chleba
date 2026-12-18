import Styles from "./DmToasts.module.css";
import { TTL_MS } from "./toastQueue.js";
import { REACTIONS, REACTION_LABELS } from "../../sheet/chat/chat.js";

const ICONS = { hp: "🛡", insp: "✨", ds: "💀", item: "🎒", cond: "⚠", conc: "🔮", msg: "" };

// A DM message can be answered right here: onReact(notice, "u" | "d" | "q"), onReply(notice) opens the chat.
export default function DmToasts({ notices, onDismiss, onReact, onReply }) {
  if (!notices.length) return null;
  return (
    <div className={Styles.stack} role="status" aria-live="polite">
      {notices.map((n) => (
        <div key={n.id} className={`${Styles.toast} ${n.sticky ? Styles.sticky : ""}`}>
          {ICONS[n.kind] ? <span className={Styles.icon}>{ICONS[n.kind]}</span> : null}
          <div className={Styles.text}>
            {n.text}
            {n.kind === "msg" && n.ref && (onReact || onReply) && (
              <div className={Styles.actions}>
                {onReact &&
                  Object.entries(REACTIONS).map(([k, icon]) => (
                    <button key={k} type="button" aria-label={REACTION_LABELS[k]} title={REACTION_LABELS[k]} onClick={() => onReact(n, k)}>
                      {icon}
                    </button>
                  ))}
                {onReply && (
                  <button type="button" onClick={() => onReply(n)}>
                    Odpovědět
                  </button>
                )}
              </div>
            )}
          </div>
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
