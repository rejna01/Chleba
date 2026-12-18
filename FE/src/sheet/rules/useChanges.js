import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { saveCompared } from "../saveCompared.js";

const applied = (changes, raw) => changes.reduce((text, change) => change(text), raw);

// A hidden field that is changed only by functions of its stored text: save(change). A change
// shows at once (`text`); one that wasn't saved stays shown and goes out with the next one.
export function useChanges({ char, field, raw, onStored, failed }) {
  const [pending, setPending] = useState([]);
  const [error, setError] = useState("");
  const newest = useRef(raw);
  const waiting = useRef([]);
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    newest.current = raw;
  }, [raw]);

  // sends what waits; resolves to whether everything is stored
  const settled = useCallback(
    () =>
      (queue.current = queue.current.then(async () => {
        const sent = waiting.current;
        if (!sent.length) return true;
        const r = await saveCompared({ char, field, raw: newest.current, change: (stored) => applied(sent, stored) });
        if (r.ok) {
          newest.current = r.raw;
          onStored(r.raw);
          waiting.current = waiting.current.slice(sent.length);
          setPending(waiting.current);
        }
        setError(r.ok ? "" : failed);
        return r.ok;
      })),
    [char, field, onStored, failed],
  );
  const save = useCallback(
    (change) => {
      waiting.current = [...waiting.current, change];
      setPending(waiting.current);
      return settled();
    },
    [settled],
  );
  const clearError = useCallback(() => setError(""), []);
  const text = useMemo(() => applied(pending, raw), [pending, raw]);
  return { text, save, settled, error, clearError };
}
