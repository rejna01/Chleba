import { useCallback, useMemo } from "react";
import { addCompanion, readCompanions } from "./companionList.js";
import { newId } from "./newId.js";
import { useChanges } from "./useChanges.js";

// The character's companions; `save` takes the changes from companionList.js.
export function useCompanions(char, raw, onStored) {
  const failed = "Společníka se nepodařilo uložit. Zkusím to znovu s další změnou.";
  const { text, save, settled, error, clearError } = useChanges({ char, field: "_companions", raw, onStored, failed });
  const companions = useMemo(() => readCompanions(text), [text]);
  const add = useCallback(
    (companion) => {
      const id = newId();
      save(addCompanion({ id, ...companion }));
      return id;
    },
    [save],
  );
  return { companions, text, add, save, settled, error, clearError };
}
