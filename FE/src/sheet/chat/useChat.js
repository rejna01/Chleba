import { useCallback, useEffect, useRef, useState } from "react";
import { newId } from "../rules/newId.js";
import { unread } from "./chat.js";

const NOT_SENT = "Neodesláno. Zkus to znovu.";
const NOT_REACTED = "Reakce se neuložila. Zkus to znovu.";

async function call(char, path = "", body) {
  const res = await fetch(`/api/messages/${encodeURIComponent(char)}${path}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

// The conversation of one character with the DM, kept as the server has it.
// Everything is tagged with its character, so nothing of another one's chat shows after a switch.
export function useChat(char) {
  const [stored, setStored] = useState({ char: null, messages: [], dm: true });
  const [draftOf, setDraftOf] = useState({ char, text: "" });
  const [sending, setSending] = useState(false);
  const [errorOf, setErrorOf] = useState({ char: null, text: null });
  const charRef = useRef(char);
  const asked = useRef(0); // answers are numbered: an older one never replaces a newer
  const shown = useRef(0);
  const pending = useRef(null); // { char, i, t }: the draft being sent keeps its id until stored
  const seeing = useRef(new Set());

  useEffect(() => {
    charRef.current = char;
  }, [char]);

  const request = useCallback(async (forChar, path, body) => {
    const n = ++asked.current;
    const answer = await call(forChar, path, body);
    if (forChar === charRef.current && n > shown.current) {
      shown.current = n;
      setStored({ char: forChar, messages: answer.messages, dm: answer.dm });
    }
    return answer;
  }, []);

  const reload = useCallback(() => request(charRef.current).catch(() => null), [request]);

  useEffect(() => {
    if (char) reload();
  }, [char, reload]);

  const mine = stored.char === char;
  const messages = mine ? stored.messages : [];
  const draft = draftOf.char === char ? draftOf.text : "";
  const error = errorOf.char === char ? errorOf.text : null;
  const setDraft = useCallback((text) => setDraftOf({ char: charRef.current, text }), []);
  const fail = (forChar, text) => setErrorOf({ char: forChar, text });

  const send = useCallback(async () => {
    const forChar = charRef.current;
    const text = draft.trim();
    if (!text || sending) return;
    const p = pending.current;
    const message = p && p.char === forChar && p.t === text ? p : { char: forChar, i: newId(), t: text };
    pending.current = message;
    setSending(true);
    const done = () => {
      if (pending.current === message) pending.current = null;
      // only the text that was sent is cleared: what was typed meanwhile stays
      setDraftOf((now) => (now.char === forChar && now.text === draft ? { char: forChar, text: "" } : now));
      setErrorOf((now) => (now.char === forChar ? { char: forChar, text: null } : now));
    };
    try {
      await request(forChar, "", { i: message.i, t: text });
      done();
    } catch {
      // the answer may be lost while the message is stored: look before saying so
      const answer = await request(forChar).catch(() => null);
      if (answer?.messages.some((m) => m.i === message.i)) done();
      else fail(forChar, NOT_SENT);
    } finally {
      setSending(false);
    }
  }, [draft, sending, request]);

  const react = useCallback(
    (i, r) => {
      const forChar = charRef.current;
      return request(forChar, `/${encodeURIComponent(i)}/react`, { r }).then(
        () => setErrorOf((now) => (now.char === forChar ? { char: forChar, text: null } : now)),
        () => fail(forChar, NOT_REACTED),
      );
    },
    [request],
  );

  // marks DM messages read; one request per id at a time, a failed one is tried again next time
  const seen = useCallback(
    (ids) => {
      const forChar = charRef.current;
      const fresh = ids.filter((i) => !seeing.current.has(forChar + "|" + i));
      if (!fresh.length) return;
      fresh.forEach((i) => seeing.current.add(forChar + "|" + i));
      request(forChar, "/seen", { ids: fresh })
        .catch(() => null)
        .finally(() => fresh.forEach((i) => seeing.current.delete(forChar + "|" + i)));
    },
    [request],
  );

  return {
    messages,
    dm: mine ? stored.dm : true,
    unread: unread(messages),
    draft,
    setDraft,
    send,
    sending,
    error,
    react,
    seen,
    reload,
  };
}

// a reaction from where there is no chat (the old sheet's toasts)
export const postReaction = (char, i, r) => call(char, `/${encodeURIComponent(i)}/react`, { r });
