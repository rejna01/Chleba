import { useCallback, useEffect, useRef, useState } from "react";
import { addNotice, removeNotice, expiredIds } from "./toastQueue.js";

// Live DM changes for one character: calls onFields({ fieldId: value }) for DM
// edits and keeps the list of toasts. Sticky toasts are loaded from the server,
// so ones that arrived while the player was offline still show.
export function useLiveCharacter(charId, { onFields, onReconnect } = {}) {
  const [notices, setNotices] = useState([]);
  const noticesRef = useRef(notices);
  const callbacks = useRef({ onFields, onReconnect });
  useEffect(() => {
    noticesRef.current = notices;
  }, [notices]);
  useEffect(() => {
    callbacks.current = { onFields, onReconnect };
  }, [onFields, onReconnect]);

  useEffect(() => {
    if (!charId) return undefined;
    let closed = false;
    let firstOpen = true;

    const loadSticky = () =>
      fetch(`/api/notices/${encodeURIComponent(charId)}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((list) => {
          if (closed) return;
          setNotices((prev) => list.reduce(addNotice, prev.filter((n) => !n.sticky)));
        })
        .catch(() => {});

    const es = new EventSource("/api/events");
    es.onopen = () => {
      loadSticky();
      if (!firstOpen) callbacks.current.onReconnect?.();
      firstOpen = false;
    };
    es.onmessage = (msg) => {
      let ev;
      try {
        ev = JSON.parse(msg.data);
      } catch {
        return;
      }
      if (!ev || ev.p !== `chars/${charId}`) return;
      if (Array.isArray(ev.dismissed)) setNotices((prev) => ev.dismissed.reduce(removeNotice, prev));
      if (ev.source !== "dm") return;
      if (ev.fields && Object.keys(ev.fields).length) callbacks.current.onFields?.(ev.fields);
      if (Array.isArray(ev.notices) && ev.notices.length) {
        // time toasts by this device's clock, not the server's
        const now = Date.now();
        setNotices((prev) => ev.notices.map((n) => ({ ...n, createdAt: now })).reduce(addNotice, prev));
      }
    };

    const timer = setInterval(() => {
      setNotices((prev) => {
        const ids = expiredIds(prev, Date.now());
        return ids.length ? prev.filter((n) => !ids.includes(n.id)) : prev;
      });
    }, 1000);

    return () => {
      closed = true;
      es.close();
      clearInterval(timer);
    };
  }, [charId]);

  const dismiss = useCallback((id) => {
    const notice = noticesRef.current.find((n) => n.id === id);
    if (notice?.sticky) {
      fetch(`/api/notices/${id}/dismiss`, { method: "POST" }).catch(() => {});
    }
    setNotices((prev) => removeNotice(prev, id));
  }, []);

  return { notices, dismiss };
}
