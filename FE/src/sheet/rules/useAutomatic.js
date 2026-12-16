import { useMemo } from "react";
import { currentClasses, isOld2014 } from "./classes.js";
import { resourcesOf } from "./resources.js";
import { slotTotals } from "./slots.js";
import { useClassDetails } from "./useClassDetails.js";
import { useRules } from "./useRules.js";

// Spell slots and resources by the rules. Nothing is loaded for a character without a picked
// class and feats; without rules data only the player's own counters are left.
export function useAutomatic(values, feats) {
  const picks = useMemo(() => currentClasses(values) || [], [values]);
  const classes = useClassDetails(picks);
  const needed = picks.length > 0 || feats.length > 0;
  const index = useRules(needed);
  // slots of some of the classes would be a wrong number, and a click stores it
  const { slots, pact } = slotTotals(picks, classes.state === "ready" ? classes.details : []);
  const list = resourcesOf({ picks, details: classes.details, feats, index: index.index, values, pact });
  const retry = () => {
    classes.retry();
    index.retry();
  };
  const rules = { state: classes.state === "ready" && needed ? index.state : classes.state, retry };
  return { slots, old2014: isOld2014(classes.details), turn: { picks, details: classes.details, index: index.index }, resources: { list, picked: picks.length > 0, needed, rules } };
}
