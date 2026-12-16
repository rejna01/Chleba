import { useEffect, useRef, useState } from "react";

// What is being typed into a field; saved when the player leaves it or the field goes away.
export function useDraft(value, onSave) {
  const [draft, setDraft] = useState(null);
  const unsaved = useRef(null);
  const set = (text) => {
    setDraft(text);
    unsaved.current = text === null || text === value ? null : () => onSave(text);
  };
  useEffect(
    () => () => {
      const save = unsaved.current;
      save?.();
    },
    [],
  );
  return {
    value: draft ?? value,
    onChange: (e) => set(e.target.value),
    onBlur: () => {
      unsaved.current?.();
      set(null);
    },
  };
}
