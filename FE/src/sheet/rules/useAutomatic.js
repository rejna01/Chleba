import { useMemo } from "react";
import { currentClasses } from "./classes.js";
import { resourcesOf } from "./resources.js";
import { slotTotals } from "./slots.js";
import { useClassDetails } from "./useClassDetails.js";
import { useRules } from "./useRules.js";

// Spell slots and resources by the rules. Nothing is loaded for a character without a picked
// class and feats; without rules data only the player's own counters are left.
export function useAutomatic(values, feats) {
  const picks = useMemo(() => currentClasses(values) || [], [values]);
  const { details, state, retry } = useClassDetails(picks);
  const { index } = useRules(picks.length > 0 || feats.length > 0);
  // slots of some of the classes would be a wrong number, and a click stores it
  const { slots, pact } = slotTotals(picks, state === "ready" ? details : []);
  const list = resourcesOf({ picks, details, feats, index, values, pact });
  return { slots, resources: { list, picked: picks.length > 0, rules: { state, retry } } };
}
