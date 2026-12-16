import { useCallback, useMemo } from "react";
import { addFeat, editFeat, readFeats, removeFeat } from "./featList.js";
import { useChanges } from "./useChanges.js";
import { newId } from "./newId.js";

// The character's feats and the only way to change them.
export function useFeats(char, raw, onStored) {
  const failed = "Featy se nepodařilo uložit. Zkusím to znovu s další změnou.";
  const { text, save, error, clearError } = useChanges({ char, field: "_feats", raw, onStored, failed });
  const add = useCallback((feat) => save(addFeat({ id: newId(), ...feat })), [save]);
  const edit = useCallback((id, part) => save(editFeat(id, part)), [save]);
  const remove = useCallback((id) => save(removeFeat(id)), [save]);
  const feats = useMemo(() => readFeats(text), [text]);
  return { feats, add, edit, remove, error, clearError };
}
