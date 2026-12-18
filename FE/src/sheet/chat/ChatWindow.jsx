import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import FloatingWindow from "../cheat/FloatingWindow.jsx";
import { REACTIONS, REACTION_LABELS, timeText, unreadIds } from "./chat.js";
import Styles from "./Chat.module.css";

const onVisibility = (changed) => {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
};
const isVisible = () => document.visibilityState === "visible";
const AT_END = 40; // px from the bottom that still count as "at the newest message"

function Message({ m, onReact }) {
  if (m.f === "ses")
    return (
      <li className={Styles.divider}>
        <span>{m.t}</span> <small>{timeText(m.at)}</small>
      </li>
    );
  const mine = m.f === "pl";
  return (
    <li className={mine ? Styles.mine : Styles.theirs}>
      <div className={Styles.bubble}>{m.t}</div>
      <div className={Styles.meta}>
        {mine ? "Ty" : "DM"} · {timeText(m.at)}
        {!mine && (
          <span className={Styles.reactions}>
            {Object.entries(REACTIONS).map(([k, icon]) => (
              <button
                key={k}
                type="button"
                aria-pressed={m.r === k}
                aria-label={REACTION_LABELS[k]}
                title={REACTION_LABELS[k]}
                onClick={() => onReact(m.i, k)}
              >
                {icon}
              </button>
            ))}
          </span>
        )}
      </div>
    </li>
  );
}

// The conversation with the DM over the sheet. Messages shown here on a visible tab count as read.
export default function ChatWindow({ chat, onClose }) {
  const { messages, dm, draft, setDraft, send, sending, error, react, seen } = chat;
  const list = useRef(null);
  const atEnd = useRef(true);
  const visible = useSyncExternalStore(onVisibility, isVisible);

  useLayoutEffect(() => {
    if (atEnd.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    const ids = unreadIds(messages);
    if (visible && ids.length) seen(ids);
  }, [messages, visible, seen]);

  return (
    <FloatingWindow title="Chat s DM" name="chat." shift={390} focusHeader={false} onClose={onClose}>
      <div className={Styles.chat}>
        {!dm && <p className={Styles.note}>DM tuhle postavu ve svém DM Screenu nemá, zprávu neuvidí.</p>}
        <ol
          ref={list}
          className={Styles.list}
          role="log"
          aria-label="Zprávy"
          onScroll={(e) => {
            const el = e.currentTarget;
            atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < AT_END;
          }}
        >
          {messages.length === 0 && <li className={Styles.note}>Zatím žádné zprávy. Napiš DMovi cokoli, uvidí to jen DM.</li>}
          {messages.map((m) => (
            <Message key={m.i} m={m} onReact={react} />
          ))}
        </ol>
        {error && (
          <p role="alert" className={Styles.error}>
            {error}
          </p>
        )}
        <form
          className={Styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            atEnd.current = true;
            send();
          }}
        >
          <textarea
            autoFocus
            rows={2}
            maxLength={2000}
            aria-label="Zpráva pro DM"
            placeholder="Napiš zprávu DMovi… (Enter odešle, Shift+Enter nový řádek)"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              atEnd.current = true;
              send();
            }}
          />
          <button type="submit" disabled={!draft.trim() || sending}>
            Odeslat
          </button>
        </form>
      </div>
    </FloatingWindow>
  );
}
