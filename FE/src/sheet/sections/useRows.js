import { useState } from "react";
import { rowState } from "../values.js";

// Rows of a list that grows: the filled ones plus empty ones the player added.
export function useRows(values, prefixes, minCount) {
  const [wanted, setWanted] = useState(0);
  const { rows, canRemove } = rowState(values, prefixes, minCount, wanted);
  return {
    rows,
    add: () => setWanted(rows.length + 1),
    remove: canRemove ? () => setWanted(rows.length - 1) : undefined,
  };
}
