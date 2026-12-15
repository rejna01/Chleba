import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readViews } from "./views.js";
import { saveViews } from "./saveViews.js";

// The character's saved views and the only way to change them: change(update) resolves to
// whether it was saved. Changes run one after another, each on the newest stored text.
export function useViews(char, raw, onStored) {
  const [error, setError] = useState("");
  const state = useMemo(() => readViews(raw), [raw]);
  const newest = useRef(raw);
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    newest.current = raw;
  }, [raw]);

  const change = useCallback(
    (update) => {
      const run = async () => {
        const r = await saveViews({ char, raw: newest.current, update });
        if (r.ok) {
          newest.current = r.raw;
          onStored(r.raw);
        }
        setError(r.ok ? "" : "Vzhled se nepodařilo uložit. Zkus to znovu.");
        return r.ok;
      };
      const result = queue.current.then(run);
      queue.current = result;
      return result;
    },
    [char, onStored],
  );
  const clearError = useCallback(() => setError(""), []);
  return { state, change, error, clearError };
}
