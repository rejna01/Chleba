import { useCallback, useEffect, useRef, useState } from "react";
import { newId } from "../rules/newId.js";
import { changeMany } from "./changeMany.js";
import { lossBetween, reminderAfter, shownReminders, stillTrue } from "./reminders.js";

const FAILED = "Změnu se nepodařilo uložit, nic se nezměnilo.";
const UNSURE = "Server neodpověděl, změna se možná uložila. Než ji zopakuješ, zkontroluj hodnoty.";

// Conditions, exhaustion, concentration and HP of one character. `settled()` resolves when the
// fields typed by the player are stored, so "39" and then damage count in this order. `newestRef` is a
// ref of the values, ahead of what is drawn.
export function useSheetState({ char, values, newestRef, settled, onStored, onUnsure }) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(0);
  const [reminders, setReminders] = useState([]);
  const during = useRef({}); // what the DM changed while a request was on its way
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    newestRef.current = values;
  }, [values, newestRef]);

  const remind = useCallback((before, after, damage) => {
    const reminder = reminderAfter(before, after, damage);
    const added = reminder ? [{ id: newId(), ...reminder }] : [];
    setReminders((list) => stillTrue([...stillTrue(list, before), ...added], after));
  }, []);

  // `change` as in hp.js and conditions.js, `damage` the amount the player took by it
  const change = useCallback(
    (how, { damage = 0 } = {}) => {
      setSaving((n) => n + 1);
      const run = async () => {
        await settled();
        const fetchFn = (...request) => {
          during.current = {};
          return fetch(...request);
        };
        const r = await changeMany({ char, values: newestRef.current, change: how, fetchFn });
        setSaving((n) => n - 1);
        setError(r.ok ? "" : r.unsure ? UNSURE : FAILED);
        if (!r.ok) {
          if (r.unsure) onUnsure();
          return r;
        }
        // the DM's change that isn't the one this was computed on came after it
        const later = Object.entries(during.current).filter(([id, value]) => id in r.stored && value !== String(r.from[id] ?? ""));
        const stored = { ...r.stored, ...Object.fromEntries(later) };
        newestRef.current = { ...newestRef.current, ...stored };
        if (Object.keys(stored).length) onStored(stored);
        remind(r.from, { ...r.from, ...r.stored }, Object.keys(r.stored).length ? damage : 0);
        return r;
      };
      const done = queue.current.then(run);
      queue.current = done.catch(console.error);
      return done;
    },
    [char, newestRef, settled, onStored, onUnsure, remind],
  );

  // the DM's live changes; not what a load brings, so nothing is said twice
  const fromDm = useCallback(
    (changed) => {
      Object.assign(during.current, changed);
      const before = newestRef.current;
      if (!before) return;
      newestRef.current = { ...before, ...changed };
      remind(before, newestRef.current, lossBetween(before, newestRef.current));
    },
    [newestRef, remind],
  );

  const answer = useCallback((id) => setReminders((list) => list.filter((r) => r.id !== id)), []);
  const clearError = useCallback(() => setError(""), []);
  return { change, saving: saving > 0, error, clearError, fromDm, reminders: values ? shownReminders(reminders, values) : [], answer };
}
