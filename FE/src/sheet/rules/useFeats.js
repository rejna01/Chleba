import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { saveCompared } from "../saveCompared.js";
import { addFeat, editFeat, readFeats, removeFeat } from "./featList.js";

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const applied = (changes) => (raw) => changes.reduce((text, change) => change(text), raw);

// The character's feats and the only way to change them. A change shows at once; one that
// wasn't saved stays shown and goes out with the next one.
export function useFeats(char, raw, onStored) {
  const [pending, setPending] = useState([]);
  const [error, setError] = useState("");
  const newest = useRef(raw);
  const waiting = useRef([]);
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    newest.current = raw;
  }, [raw]);

  const save = useCallback(
    (change) => {
      waiting.current = [...waiting.current, change];
      setPending(waiting.current);
      queue.current = queue.current.then(async () => {
        const sent = waiting.current;
        if (!sent.length) return;
        const r = await saveCompared({ char, field: "_feats", raw: newest.current, change: applied(sent) });
        if (r.ok) {
          newest.current = r.raw;
          onStored(r.raw);
          waiting.current = waiting.current.slice(sent.length);
          setPending(waiting.current);
        }
        setError(r.ok ? "" : "Featy se nepodařilo uložit. Zkusím to znovu s další změnou.");
      });
    },
    [char, onStored],
  );
  const add = useCallback((feat) => save(addFeat({ id: newId(), ...feat })), [save]);
  const edit = useCallback((id, part) => save(editFeat(id, part)), [save]);
  const remove = useCallback((id) => save(removeFeat(id)), [save]);
  const clearError = useCallback(() => setError(""), []);
  const feats = useMemo(() => readFeats(applied(pending)(raw)), [pending, raw]);
  return { feats, add, edit, remove, error, clearError };
}
