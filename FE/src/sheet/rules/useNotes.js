import { useCallback, useEffect, useRef, useState } from "react";
import { saveCompared } from "../saveCompared.js";
import { readChoices, withNotes } from "./features.js";

// The notes to features and the only way to change them: save(id, text). Each save adds only
// the notes written here to what is stored. One that wasn't saved stays shown and goes out
// with the next one.
export function useNotes(char, raw, onStored) {
  const [pending, setPending] = useState({});
  const [error, setError] = useState("");
  const newest = useRef(raw);
  const waiting = useRef({});
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    newest.current = raw;
  }, [raw]);

  const save = useCallback(
    (id, text) => {
      waiting.current = { ...waiting.current, [id]: text };
      setPending(waiting.current);
      queue.current = queue.current.then(async () => {
        const sent = waiting.current;
        if (!Object.keys(sent).length) return;
        const change = (stored) => withNotes(stored, sent);
        const r = await saveCompared({ char, field: "_choices", raw: newest.current, change });
        if (r.ok) {
          newest.current = r.raw;
          onStored(r.raw);
          const left = Object.entries(waiting.current).filter(([k, v]) => sent[k] !== v);
          waiting.current = Object.fromEntries(left);
          setPending(waiting.current);
        }
        setError(r.ok ? "" : "Poznámku se nepodařilo uložit. Zkusím to znovu s další poznámkou.");
      });
    },
    [char, onStored],
  );
  const clearError = useCallback(() => setError(""), []);
  return { notes: { ...readChoices({ _choices: raw }), ...pending }, save, error, clearError };
}
